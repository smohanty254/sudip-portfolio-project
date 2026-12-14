import { CollaborationLifecycle, createApp } from './app.js'
import { createCollaborationServer } from './collaboration.js'
import type pg from 'pg'

async function start() {
  const app = await createApp()
  try {
    if (process.env.COLLABORATION_ORIGINS) {
      await app.init()
      app.get(CollaborationLifecycle).server = await createCollaborationServer(
        app.getHttpServer(),
        app.get<pg.Pool>('DATABASE_POOL'),
        process.env.COLLABORATION_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
      )
    }
    await app.listen(Number(process.env.PORT ?? 4000), process.env.HOST ?? '127.0.0.1')
  } catch (error) {
    await app.close()
    throw error
  }
}

start().catch((error: unknown) => {
  console.error('Failed to start NestJS API', error)
  process.exitCode = 1
})
