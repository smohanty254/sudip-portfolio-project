import { BadRequestException, ForbiddenException, Inject, Injectable, OnApplicationShutdown, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import type pg from 'pg'
import type { InventoryCache } from './inventory-cache.js'
import { parseInventory } from './inventory-validation.js'
import { defaultSettings, parseAppSettings } from './app-settings.js'

@Injectable()
export class InventoryService implements OnModuleInit, OnApplicationShutdown {
  private databaseAvailable: boolean | null = null

  constructor(
    @Inject('DATABASE_POOL') private readonly pool: pg.Pool,
    @Inject('INVENTORY_WRITES_ENABLED') readonly writesEnabled: boolean,
    @Inject('INVENTORY_CACHE') private readonly cache: InventoryCache | null,
  ) {}

  async onModuleInit() {
    try {
      await this.pool.query(`
      CREATE TABLE IF NOT EXISTS inventory (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(80) NOT NULL,
        stock INTEGER NOT NULL CHECK (stock >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)
      await this.pool.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
        query_timeout_ms INTEGER NOT NULL CHECK (query_timeout_ms BETWEEN 1000 AND 60000)
      )
    `)
      this.databaseAvailable = true
    } catch (error) {
      console.warn('Database unavailable; inventory and settings endpoints will be disabled.', error instanceof Error ? error.message : error)
    }
  }

  async onApplicationShutdown() {
    if (this.cache) await this.cache.close()
    await this.pool.end()
  }

  async list() {
    if (this.databaseAvailable === false) throw new ServiceUnavailableException('Database unavailable')
    if (this.cache) {
      const cached = await this.cache.get()
      if (cached !== null) return cached
    }
    const { rows } = await this.pool.query(
      'SELECT id, name, category, stock, CASE WHEN stock < 10 THEN $1 ELSE $2 END AS status FROM inventory ORDER BY id',
      ['Low stock', 'Healthy'],
    )
    if (this.cache) await this.cache.set(rows)
    return rows
  }

  async create(body: unknown) {
    if (!this.writesEnabled) throw new ForbiddenException('Inventory writes are disabled')
    if (this.databaseAvailable === false) throw new ServiceUnavailableException('Database unavailable')
    const item = parseInventory(body)
    if (!item) throw new BadRequestException('Invalid name, category, or stock')
    const { rows } = await this.pool.query(
      `INSERT INTO inventory (name, category, stock) VALUES ($1, $2, $3)
       RETURNING id, name, category, stock,
       CASE WHEN stock < 10 THEN 'Low stock' ELSE 'Healthy' END AS status`,
      [item.name, item.category, item.stock],
    )
    return rows[0]
  }

  async getSettings() {
    if (this.databaseAvailable === false) throw new ServiceUnavailableException('Database unavailable')
    const { rows } = await this.pool.query('SELECT query_timeout_ms FROM app_settings WHERE id = TRUE')
    return rows.length ? { queryTimeoutMs: rows[0].query_timeout_ms } : defaultSettings
  }

  async saveSettings(body: unknown) {
    if (this.databaseAvailable === false) throw new ServiceUnavailableException('Database unavailable')
    const settings = parseAppSettings(body)
    await this.pool.query(
      'INSERT INTO app_settings (id, query_timeout_ms) VALUES (TRUE, $1) ON CONFLICT (id) DO UPDATE SET query_timeout_ms = EXCLUDED.query_timeout_ms',
      [settings.queryTimeoutMs],
    )
    return settings
  }
}
