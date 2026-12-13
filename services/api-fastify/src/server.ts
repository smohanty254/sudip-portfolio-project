import { createApp } from './app.js'

async function start() {
  const app = await createApp()
  try {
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
