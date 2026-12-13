import { app } from './app.js'

const port = Number(process.env.EXPRESS_PORT ?? 4001)

app.listen(port, '0.0.0.0', () => {
  console.log(`Express compatibility service listening on ${port}`)
})
