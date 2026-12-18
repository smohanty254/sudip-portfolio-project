import 'reflect-metadata'
import { BeforeApplicationShutdown, Injectable, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import mercurius from 'mercurius'
import pg from 'pg'
import { connectInventoryCache } from './inventory-cache.js'
import { createAdminAuthorizer } from './admin-auth.js'
import { InventoryService } from './inventory-service.js'
import { FormService } from './form-service.js'
import { ApiController, skills } from './api-controller.js'
import { ChatController } from './chat-controller.js'
import { PortfolioChat } from './portfolio-chat.js'
import type { Server as SocketServer } from 'socket.io'

@Injectable()
export class CollaborationLifecycle implements BeforeApplicationShutdown {
  server?: SocketServer

  beforeApplicationShutdown() {
    this.server?.disconnectSockets(true)
    this.server?.engine.close()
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
    controllers: [ApiController, ChatController],
    providers: [
      InventoryService,
      FormService,
      PortfolioChat,
      CollaborationLifecycle,
      { provide: 'DATABASE_POOL', useValue: pool },
      { provide: 'INVENTORY_WRITES_ENABLED', useValue: options.inventoryWritesEnabled },
      { provide: 'INVENTORY_CACHE', useValue: cache },
      { provide: 'ADMIN_AUTHORIZER', useValue: authorizeAdmin },
    ],
  })
  class ConfiguredAppModule {}
  const app = await NestFactory.create<NestFastifyApplication>(ConfiguredAppModule, new FastifyAdapter({ trustProxy: false, bodyLimit: 262144 }))
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean)
  const fastify = app.getHttpAdapter().getInstance()
  if (typeof fastify.addHook === 'function') fastify.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()')
    reply.header('Cross-Origin-Opener-Policy', 'same-origin')
    reply.header('Cross-Origin-Resource-Policy', 'same-origin')
    reply.header('X-Permitted-Cross-Domain-Policies', 'none')

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      reply.header('Cache-Control', 'no-store')
      const origin = request.headers.origin
      const referer = request.headers.referer
      let source: string | undefined
      if (typeof origin === 'string') source = origin
      else if (typeof referer === 'string') {
        try { source = new URL(referer).origin } catch { source = 'invalid-referer' }
      }
      if (source && allowedOrigins?.length && !allowedOrigins.includes(source)) {
        return reply.code(403).send({ statusCode: 403, message: 'Cross-origin request rejected' })
      }
      if (!source && !allowedOrigins?.length) {
        // Local CLI and health tooling remain permitted when CORS is intentionally disabled.
      }
    }
  })

  if ('enableCors' in app && typeof app.enableCors === 'function') {
    app.enableCors({
      origin: allowedOrigins?.length ? allowedOrigins : false,
      credentials: true,
    })
  }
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
