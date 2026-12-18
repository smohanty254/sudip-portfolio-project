import { memo, useState } from 'react'
import type { FormEvent } from 'react'
import { fetchWithTimeout } from './settings'
import { useAbortableTask, useOptimizedAction, useSanitizedInput } from '../../shared/react-hooks'

type Answer = { answer: string; sources: string[] }

const PortfolioChat = memo(function PortfolioChat() {
  const [question, setQuestion] = useSanitizedInput('', 500)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const runAbortable = useAbortableTask()
  const optimizedAction = useOptimizedAction()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setError('')
    setAnswer(null)
    try {
      await runAbortable(async (signal) => {
      const response = await fetchWithTimeout('/api/chat', 20000, signal, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      })
      const value: unknown = await response.json()
      if (!value || typeof value !== 'object' || !('answer' in value) || typeof value.answer !== 'string' ||
          !('sources' in value) || !Array.isArray(value.sources) || !value.sources.every((source: unknown) => typeof source === 'string')) {
        throw new Error('The assistant returned an invalid response.')
      }
      const answerText = value.answer
      const answerSources = value.sources as string[]
      optimizedAction.run(() => setAnswer({ answer: answerText, sources: answerSources }))
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The assistant is unavailable.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="lab-panel portfolio-chat" aria-labelledby="portfolio-chat-title">
    <span className="section-kicker">PORTFOLIO ASSISTANT</span>
    <h2 id="portfolio-chat-title">Ask about Sudip and this portfolio</h2>
    <p>Ask about his career, experience, skills, projects, architecture, location, or contact details. Gemini summarizes matched public facts when configured; otherwise the assistant returns a verified fact-based response. Do not enter sensitive information.</p>
    <form onSubmit={(event) => { void submit(event) }}>
      <label htmlFor="portfolio-question">Your question</label>
      <textarea id="portfolio-question" maxLength={500} required value={question} onChange={(event) => setQuestion(event.target.value)} />
      <button type="submit" disabled={busy || optimizedAction.pending}>{busy || optimizedAction.pending ? 'Thinking…' : 'Ask assistant'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {answer && <div role="status"><p>{answer.answer}</p>{answer.sources.length > 0 && <small>Sources: {answer.sources.join(', ')}</small>}</div>}
  </section>
})

export default PortfolioChat
