import { afterEach, expect, jest, test } from '@jest/globals'
import { PortfolioChat } from '../src/portfolio-chat.js'
import { ChatController } from '../src/chat-controller.js'

const originalFetch = globalThis.fetch
const originalKey = process.env.GEMINI_API_KEY
const originalModel = process.env.GEMINI_MODEL

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = originalKey
  if (originalModel === undefined) delete process.env.GEMINI_MODEL
  else process.env.GEMINI_MODEL = originalModel
})

test('retrieves relevant public facts and forwards the visitor question when Gemini is configured', async () => {
  process.env.GEMINI_API_KEY = 'test-key'
  delete process.env.GEMINI_MODEL
  const request = jest.fn<typeof fetch>().mockResolvedValue({
    ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: ' Forms support conditional rules. ' }] } }] }),
  } as Response)
  globalThis.fetch = request
  const controller = new ChatController(new PortfolioChat())
  await expect(controller.ask({ question: 'Does the form designer work? secret-example' })).resolves.toEqual({
    answer: 'Forms support conditional rules.', sources: ['Form designer'],
  })
  expect(request).toHaveBeenCalledTimes(1)
  const [url, options] = request.mock.calls[0]
  expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
  expect(options?.headers).toEqual({ 'Content-Type': 'application/json', 'x-goog-api-key': 'test-key' })
  expect(options?.body).toContain('conditional visibility')
  expect(options?.body).toContain('secret-example')
  expect(options?.body).toContain('Does the form designer work?')
})

test('validates input and does not call the provider for unmatched questions', async () => {
  const request = jest.fn<typeof fetch>()
  globalThis.fetch = request
  const chat = new PortfolioChat()
  await expect(chat.ask({ question: ' ' })).rejects.toMatchObject({ status: 400 })
  await expect(chat.ask({ question: 'x'.repeat(501) })).rejects.toMatchObject({ status: 400 })
  await expect(chat.ask({ question: 'weather' })).resolves.toMatchObject({ sources: [] })
  expect(request).not.toHaveBeenCalled()
})

test('uses profile facts as fallback and reports provider failures and invalid output', async () => {
  delete process.env.GEMINI_API_KEY
  const chat = new PortfolioChat()
  await expect(chat.ask({ question: 'Tell me about Sudip and his career' })).resolves.toMatchObject({ sources: expect.arrayContaining(['About Sudip', 'Career']) })
  process.env.GEMINI_API_KEY = 'test-key'
  process.env.GEMINI_MODEL = '../invalid'
  await expect(chat.ask({ question: 'inventory' })).rejects.toMatchObject({ status: 503 })
  delete process.env.GEMINI_MODEL
  const request = jest.fn<typeof fetch>()
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ ok: false, status: 429 } as Response)
    .mockResolvedValueOnce(new Response('invalid JSON'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [] }) } as Response)
  globalThis.fetch = request
  for (let index = 0; index < 4; index++) {
    await expect(chat.ask({ question: 'inventory' })).rejects.toMatchObject({ status: 502 })
  }
})

test('limits provider requests without silently falling back', async () => {
  process.env.GEMINI_API_KEY = 'test-key'
  delete process.env.GEMINI_MODEL
  const request = jest.fn<typeof fetch>().mockResolvedValue({
    ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Portfolio facts.' }] } }] }),
  } as Response)
  globalThis.fetch = request
  const chat = new PortfolioChat()
  for (let index = 0; index < 5; index++) await chat.ask({ question: 'forms' })
  await expect(chat.ask({ question: 'forms' })).rejects.toMatchObject({ status: 429 })
  expect(request).toHaveBeenCalledTimes(5)
})
