import { beforeEach, expect, jest, test } from '@jest/globals'

const get = jest.fn<(key: string) => Promise<string | null>>()
const set = jest.fn<(key: string, value: string, options: unknown) => Promise<void>>()
const connect = jest.fn<() => Promise<void>>()
const close = jest.fn<() => Promise<void>>()
const on = jest.fn()
const createClient = jest.fn(() => ({ get, set, connect, close, on }))
jest.unstable_mockModule('redis', () => ({ createClient }))

beforeEach(() => {
  jest.clearAllMocks()
})

test('connects, reads, writes with expiration, and closes the cache', async () => {
  const { connectInventoryCache } = await import('../src/inventory-cache.js')
  const cache = await connectInventoryCache('redis://localhost:6379')
  expect(createClient).toHaveBeenCalledWith({
    url: 'redis://localhost:6379',
    socket: { connectTimeout: 5000, reconnectStrategy: false },
  })
  expect(connect).toHaveBeenCalledTimes(1)
  get.mockResolvedValueOnce(null).mockResolvedValueOnce('[{"id":1}]')
  await expect(cache.get()).resolves.toBeNull()
  await expect(cache.get()).resolves.toEqual([{ id: 1 }])
  await cache.set([{ id: 2 }])
  expect(set).toHaveBeenCalledWith('showcase:inventory:v1', '[{"id":2}]', {
    expiration: { type: 'EX', value: 15 },
  })
  await cache.close()
  expect(close).toHaveBeenCalledTimes(1)
})

test('rejects invalid cached values and reports connection failures', async () => {
  const { connectInventoryCache } = await import('../src/inventory-cache.js')
  const cache = await connectInventoryCache('redis://localhost:6379')
  get.mockResolvedValueOnce('{}').mockResolvedValueOnce('not json')
  await expect(cache.get()).rejects.toThrow('Invalid inventory cache value')
  await expect(cache.get()).rejects.toThrow(SyntaxError)
  connect.mockRejectedValueOnce(new Error('redis unavailable'))
  await expect(connectInventoryCache('redis://localhost:6379')).rejects.toThrow('redis unavailable')
})
