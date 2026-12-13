import { createClient } from 'redis'

const key = 'showcase:inventory:v1'
const ttlSeconds = 15

export async function connectInventoryCache(url: string) {
  const client = createClient({ url, socket: { connectTimeout: 5000, reconnectStrategy: false } })
  client.on('error', (error) => console.error('Redis inventory cache error:', error.message))
  await client.connect()

  return {
    async get(): Promise<unknown[] | null> {
      const cached = await client.get(key)
      if (cached === null) return null
      const value: unknown = JSON.parse(cached)
      if (!Array.isArray(value)) throw new Error('Invalid inventory cache value')
      return value
    },
    async set(items: unknown[]) {
      await client.set(key, JSON.stringify(items), { expiration: { type: 'EX', value: ttlSeconds } })
    },
    async close() {
      await client.close()
    },
  }
}

export type InventoryCache = Awaited<ReturnType<typeof connectInventoryCache>>
