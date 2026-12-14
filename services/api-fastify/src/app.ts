import 'reflect-metadata'
import { BeforeApplicationShutdown, Body, Controller, Get, Headers, Inject, Injectable, Module, Post, Put } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import mercurius from 'mercurius'
import pg from 'pg'
import { connectInventoryCache } from './inventory-cache.js'
import { createAdminAuthorizer } from './admin-auth.js'
import { InventoryService } from './inventory-service.js'
import type { Server as SocketServer } from 'socket.io'

const skills = [
  { area: 'Frontend', technologies: ['React', 'TypeScript', 'TanStack Router', 'Microfrontends', 'React Hook Form', 'AG Grid'] },
  { area: 'Backend', technologies: ['Node.js', 'NestJS', 'Fastify', 'Express.js', 'REST', 'GraphQL'] },
  { area: 'Data & cloud', technologies: ['PostgreSQL', 'SQL Server', 'MongoDB', 'AWS Lambda', 'Azure Functions'] },
  { area: 'Delivery', technologies: ['Docker', 'GitHub Actions', 'Azure DevOps', 'CI/CD', 'Oxlint'] },
]

@Injectable()
export class CollaborationLifecycle implements BeforeApplicationShutdown {
  server?: SocketServer

  beforeApplicationShutdown() {
    this.server?.disconnectSockets(true)
    this.server?.engine.close()
  }
}

@Controller('api')
class ApiController {
  constructor(
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject('ADMIN_AUTHORIZER') private readonly authorizeAdmin: ReturnType<typeof createAdminAuthorizer>,
  ) {}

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

  @Get('settings')
  getSettings() {
    return this.inventory.getSettings()
  }

  @Put('settings')
  async updateSettings(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    await this.authorizeAdmin(authorization)
    return this.inventory.saveSettings(body)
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
  const tenantId = process.env.ENTRA_TENANT_ID
  const apiClientId = process.env.ENTRA_API_CLIENT_ID
  const spaClientId = process.env.ENTRA_SPA_CLIENT_ID
  if ((tenantId || apiClientId || spaClientId) && !(tenantId && apiClientId && spaClientId)) {
    throw new Error('All ENTRA_TENANT_ID, ENTRA_API_CLIENT_ID and ENTRA_SPA_CLIENT_ID values are required')
  }
  const authorizeAdmin = createAdminAuthorizer(tenantId && apiClientId && spaClientId ? { tenantId, apiClientId, spaClientId } : undefined)
  const cache = options.redisUrl ? await connectInventoryCache(options.redisUrl) : null
  @Module({
    controllers: [ApiController],
    providers: [
      InventoryService,
      CollaborationLifecycle,
      { provide: 'DATABASE_POOL', useValue: pool },
      { provide: 'INVENTORY_WRITES_ENABLED', useValue: options.inventoryWritesEnabled },
      { provide: 'INVENTORY_CACHE', useValue: cache },
      { provide: 'ADMIN_AUTHORIZER', useValue: authorizeAdmin },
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
