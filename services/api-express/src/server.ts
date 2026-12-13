import express from 'express'

const app = express()
const port = Number(process.env.EXPRESS_PORT ?? 4001)

app.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'express-compatibility-api' })
})

app.get('/api/legacy/summary', (_request, response) => {
  response.json({
    purpose: 'A separate Express boundary for legacy integrations.',
    migratedTo: 'Fastify handles the primary REST and GraphQL workloads.',
  })
})

app.listen(port, '0.0.0.0', () => {
  console.log(`Express compatibility service listening on ${port}`)
})
