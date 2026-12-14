import express from 'express'
import helmet from 'helmet'

export const app = express()

app.use(helmet())

app.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'express-compatibility-api' })
})

app.get('/api/legacy/summary', (_request, response) => {
  response.json({
    purpose: 'A separate Express boundary for legacy integrations.',
    migratedTo: 'Fastify handles the primary REST and GraphQL workloads.',
  })
})
