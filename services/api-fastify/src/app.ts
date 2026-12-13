import 'reflect-metadata'
import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Injectable, Module, OnApplicationShutdown, OnModuleInit, Post } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import mercurius from 'mercurius'
import pg from 'pg'
import { connectInventoryCache } from './inventory-cache.js'
import type { InventoryCache } from './inventory-cache.js'
import { parseInventory } from './inventory-validation.js'

const skills = [
  { area: 'Frontend', technologies: ['React', 'TypeScript', 'TanStack Router', 'Microfrontends', 'React Hook Form', 'AG Grid'] },
  { area: 'Backend', technologies: ['Node.js', 'NestJS', 'Fastify', 'Express.js', 'REST', 'GraphQL'] },
  { area: 'Data & cloud', technologies: ['PostgreSQL', 'SQL Server', 'MongoDB', 'AWS Lambda', 'Azure Functions'] },
  { area: 'Delivery', technologies: ['Docker', 'GitHub Actions', 'Azure DevOps', 'CI/CD', 'Oxlint'] },
]

@Injectable()
class InventoryService implements OnModuleInit, OnApplicationShutdown {
  constructor(
    @Inject('DATABASE_POOL') private readonly pool: pg.Pool,
    @Inject('INVENTORY_WRITES_ENABLED') readonly writesEnabled: boolean,
    @Inject('INVENTORY_CACHE') private readonly cache: InventoryCache | null,
  ) {}

  async onModuleInit() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS inventory (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(80) NOT NULL,
        stock INTEGER NOT NULL CHECK (stock >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)
  }

  async onApplicationShutdown() {
    if (this.cache) await this.cache.close()
    await this.pool.end()
  }

  async list() {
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
}

@Controller('api')
class ApiController {
  constructor(@Inject(InventoryService) private readonly inventory: InventoryService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'nestjs-fastify-api' }
  }

  @Get('skills')
  getSkills() {
    return skills
  }

  @Get('inventory')
  getInventory() {
    return this.inventory.list()
  }

  @Get('inventory/settings')
  getInventorySettings() {
    return { writesEnabled: this.inventory.writesEnabled }
  }

  @Post('inventory')
  createInventory(@Body() body: unknown) {
    return this.inventory.create(body)
  }
}

export async function createApp(pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://showcase:local-dev-only@localhost:5432/showcase',
}), options: { inventoryWritesEnabled: boolean; redisUrl?: string } = {
  inventoryWritesEnabled: process.env.INVENTORY_WRITES_ENABLED === 'true',
  redisUrl: process.env.REDIS_URL,
}) {
  if (options.redisUrl && options.inventoryWritesEnabled) {
    throw new Error('Redis inventory caching requires inventory writes to be disabled')
  }
  const cache = options.redisUrl ? await connectInventoryCache(options.redisUrl) : null
  @Module({
    controllers: [ApiController],
    providers: [
      InventoryService,
      { provide: 'DATABASE_POOL', useValue: pool },
      { provide: 'INVENTORY_WRITES_ENABLED', useValue: options.inventoryWritesEnabled },
      { provide: 'INVENTORY_CACHE', useValue: cache },
    ],
  })
  class ConfiguredAppModule {}
  const app = await NestFactory.create<NestFastifyApplication>(ConfiguredAppModule, new FastifyAdapter())
  const inventory = app.get(InventoryService)
  await app.getHttpAdapter().getInstance().register(mercurius, {
    schema: `
      type InventoryItem { id: ID!, name: String!, category: String!, stock: Int!, status: String! }
      type SkillGroup { area: String!, technologies: [String!]! }
      type Query { inventory: [InventoryItem!]!, skills: [SkillGroup!]! }
    `,
    resolvers: { Query: { inventory: () => inventory.list(), skills: () => skills } },
  })
  app.enableShutdownHooks()
  return app
}
