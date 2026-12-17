import { Inject, Injectable, OnApplicationShutdown, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import { DefaultAzureCredential } from '@azure/identity'
import { CosmosClient, type Container, type CosmosClient as CosmosClientType } from '@azure/cosmos'
import type pg from 'pg'
import { z } from 'zod'

const fieldSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(240),
  type: z.enum(['text', 'email', 'number', 'select', 'repeater', 'computed']),
  required: z.boolean(),
  bind: z.string().max(240).optional(),
  options: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
})

const formSchema = z.object({
  formId: z.string().min(1).max(120),
  title: z.string().min(1).max(240),
  version: z.number().int().min(1),
  fields: z.array(fieldSchema).max(100),
  updatedAt: z.string().optional(),
}).strict()

@Injectable()
export class FormService implements OnModuleInit, OnApplicationShutdown {
  private databaseAvailable = false
  private cosmosContainer: Container | null = null
  private cosmosSubmissions: Container | null = null
  private cosmosClient: CosmosClientType | null = null

  constructor(@Inject('DATABASE_POOL') private readonly pool: pg.Pool) {}

  async onModuleInit() {
    const cosmosEndpoint = process.env.COSMOS_ENDPOINT
    if (cosmosEndpoint) {
      try {
        this.cosmosClient = new CosmosClient({
          endpoint: cosmosEndpoint,
          aadCredentials: new DefaultAzureCredential({ managedIdentityClientId: process.env.AZURE_CLIENT_ID }),
        })
        const database = await this.cosmosClient.databases.createIfNotExists({ id: 'portfolio' })
        const forms = await database.database.containers.createIfNotExists({ id: 'forms', partitionKey: { paths: ['/formId'] } })
        const submissions = await database.database.containers.createIfNotExists({ id: 'form_submissions', partitionKey: { paths: ['/formId'] } })
        this.cosmosContainer = forms.container
        this.cosmosSubmissions = submissions.container
        this.databaseAvailable = true
        return
      } catch (error) {
        console.warn('Cosmos DB unavailable; trying PostgreSQL form persistence.', error instanceof Error ? error.message : error)
      }
    }

    try {
      await this.pool.query(`CREATE TABLE IF NOT EXISTS form_definitions (
        form_id VARCHAR(120) PRIMARY KEY,
        title VARCHAR(240) NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        schema_json JSONB NOT NULL,
        active_for_inventory BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`)
      await this.pool.query(`CREATE TABLE IF NOT EXISTS form_submissions (
        id BIGSERIAL PRIMARY KEY,
        form_id VARCHAR(120) NOT NULL REFERENCES form_definitions(form_id) ON DELETE CASCADE,
        values_json JSONB NOT NULL,
        inventory_item_id BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`)
      await this.pool.query('CREATE INDEX IF NOT EXISTS idx_form_submissions_form_id ON form_submissions(form_id)')
      await this.pool.query('CREATE INDEX IF NOT EXISTS idx_form_definitions_active ON form_definitions(active_for_inventory) WHERE active_for_inventory = TRUE')
      this.databaseAvailable = true
    } catch (error) {
      console.warn('Form database unavailable; form catalog endpoints will be disabled.', error instanceof Error ? error.message : error)
    }
  }

  async onApplicationShutdown() {
    await this.cosmosClient?.dispose()
  }

  async saveForm(input: unknown) {
    this.ensureDatabase()
    const parsed = formSchema.safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => issue.message).join('; '))
    const form = { ...parsed.data, id: parsed.data.formId, activeForInventory: true, updatedAt: new Date().toISOString() }

    if (this.cosmosContainer) {
      await this.cosmosContainer.items.upsert(form)
      const { resources } = await this.cosmosContainer.items.query({ query: 'SELECT * FROM c WHERE c.activeForInventory = true AND c.id != @formId', parameters: [{ name: '@formId', value: form.formId }] }).fetchAll()
      for (const current of resources) await this.cosmosContainer.item(current.id, current.formId).replace({ ...current, activeForInventory: false })
      return this.mapCosmosForm(form)
    }

    const { rows } = await this.pool.query(
      `INSERT INTO form_definitions (form_id, title, version, schema_json, active_for_inventory, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, TRUE, NOW())
       ON CONFLICT (form_id) DO UPDATE SET title = EXCLUDED.title, version = EXCLUDED.version,
       schema_json = EXCLUDED.schema_json, active_for_inventory = TRUE, updated_at = NOW()
       RETURNING form_id, title, version, schema_json, active_for_inventory, updated_at`,
      [form.formId, form.title, form.version, JSON.stringify(form)],
    )
    await this.pool.query('UPDATE form_definitions SET active_for_inventory = FALSE WHERE form_id <> $1', [form.formId])
    return this.mapPostgresForm(rows[0])
  }

  async listForms() {
    this.ensureDatabase()
    if (this.cosmosContainer) {
      const { resources } = await this.cosmosContainer.items.query('SELECT * FROM c ORDER BY c.updatedAt DESC').fetchAll()
      return resources.map((form) => this.mapCosmosForm(form))
    }
    const { rows } = await this.pool.query('SELECT form_id, title, version, schema_json, active_for_inventory, updated_at FROM form_definitions ORDER BY updated_at DESC')
    return rows.map((row) => this.mapPostgresForm(row))
  }

  async getActiveForm() {
    this.ensureDatabase()
    if (this.cosmosContainer) {
      const { resources } = await this.cosmosContainer.items.query('SELECT TOP 1 * FROM c WHERE c.activeForInventory = true').fetchAll()
      return resources[0] ? this.mapCosmosForm(resources[0]) : null
    }
    const { rows } = await this.pool.query('SELECT form_id, title, version, schema_json, active_for_inventory, updated_at FROM form_definitions WHERE active_for_inventory = TRUE LIMIT 1')
    return rows[0] ? this.mapPostgresForm(rows[0]) : null
  }

  async submitForm(input: unknown) {
    this.ensureDatabase()
    const schema = z.object({ formId: z.string().min(1).max(120), values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])) }).strict()
    const parsed = schema.safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => issue.message).join('; '))

    if (this.cosmosSubmissions) {
      const submission = { id: crypto.randomUUID(), formId: parsed.data.formId, values: parsed.data.values, createdAt: new Date().toISOString() }
      const { resource } = await this.cosmosSubmissions.items.create(submission)
      return resource
    }

    const { rows } = await this.pool.query(
      `INSERT INTO form_submissions (form_id, values_json)
       SELECT $1, $2::jsonb WHERE EXISTS (SELECT 1 FROM form_definitions WHERE form_id = $1)
       RETURNING id, form_id, values_json, inventory_item_id, created_at`,
      [parsed.data.formId, JSON.stringify(parsed.data.values)],
    )
    if (!rows.length) throw new Error('The selected form is not available.')
    return rows[0]
  }

  private ensureDatabase() {
    if (!this.databaseAvailable) throw new ServiceUnavailableException('Form database unavailable')
  }

  private mapCosmosForm(form: Record<string, unknown>) {
    return { formId: form.formId, title: form.title, version: form.version, updatedAt: form.updatedAt, fields: form.fields, activeForInventory: form.activeForInventory }
  }

  private mapPostgresForm(row: Record<string, unknown>) {
    const schema = row.schema_json as Record<string, unknown>
    return { formId: row.form_id, title: row.title, version: row.version, updatedAt: row.updated_at, fields: schema.fields, activeForInventory: row.active_for_inventory }
  }
}
