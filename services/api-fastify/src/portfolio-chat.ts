import { BadGatewayException, BadRequestException, HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'

const passages = [
  { title: 'About Sudip', terms: ['about', 'you', 'your', 'my', 'sudip', 'profile', 'bio', 'background', 'introduce', 'who'], text: 'Sudip Mohanty is a senior full-stack developer focused on thoughtful, maintainable digital experiences. His work spans frontend systems, reusable React components, full-stack APIs, enterprise applications, and cloud-ready deployment.' },
  { title: 'Career', terms: ['career', 'experience', 'company', 'companies', 'job', 'role', 'cognizant', 'capgemini', 'mahindra', 'bank'], text: 'Since 2024, Sudip has been a Senior Software Engineer at Cognizant, building enterprise tax workflows and microfrontend experiences for US Bank. From 2023 to 2024, he worked as a Senior Consultant at Capgemini, delivering a healthcare platform with React, Node.js, PostgreSQL, and AWS serverless services. From 2014 to 2018, he was a Software Engineer at Tech Mahindra, building enterprise web applications and supporting production UNIX/Linux systems. From 2018 to 2023, he expanded his independent project work across full-stack and cloud technologies.' },
  { title: 'Location and contact', terms: ['location', 'where', 'india', 'bhubaneswar', 'odisha', 'contact', 'email', 'reach', 'hire', 'opportunity'], text: 'Sudip is based in Bhubaneswar, Odisha, India and works in IST. He is open to the right opportunity and can be contacted at sudipmhnt@gmail.com.' },
  { title: 'Form designer', terms: ['form', 'forms', 'designer', 'validation', 'drag', 'drop', 'rules', 'collaboration'], text: 'The form designer is a separately built React microfrontend. It supports field validation, conditional visibility, reordering, and optional authenticated collaboration.' },
  { title: 'Inventory', terms: ['inventory', 'database', 'postgres', 'postgresql', 'stock', 'grid'], text: 'The inventory lab uses AG Grid and a NestJS/Fastify API backed by PostgreSQL. Inventory writes are disabled by default, and optional Redis caching supports read-only inventory.' },
  { title: 'Architecture', terms: ['architecture', 'microfrontend', 'microfrontends', 'federation', 'backend', 'frontend', 'api'], text: 'The application has a React shell, a separately built Module Federation form designer, and independent NestJS/Fastify and Express services. The Fastify service exposes REST and GraphQL.' },
  { title: 'Technologies', terms: ['skills', 'skill', 'technology', 'technologies', 'stack', 'react', 'typescript', 'node', 'nestjs', 'express', 'docker'], text: 'The portfolio demonstrates React, TypeScript, TanStack Router, React Hook Form, AG Grid, NestJS, Fastify, Express, PostgreSQL, Redis, Docker, and CI workflows.' },
  { title: 'Delivery', terms: ['testing', 'tests', 'jest', 'pipeline', 'ci', 'delivery', 'deployment', 'deploy'], text: 'The repository includes Jest unit tests, Playwright browser tests, linting, type checking, and GitHub Actions validation. Deployment is not yet configured.' },
]

const questionSchema = z.object({ question: z.string().trim().min(1).max(500) }).strict()
const responseSchema = z.object({
  candidates: z.array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional() })).optional(),
})

@Injectable()
export class PortfolioChat {
  private requests: number[] = []

  async ask(body: unknown) {
    const parsed = questionSchema.safeParse(body)
    if (!parsed.success) throw new BadRequestException('Enter a question of up to 500 characters.')
    const words = new Set(parsed.data.question.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    const matches = passages
      .map((passage) => ({ passage, score: passage.terms.filter((term) => words.has(term)).length }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ passage }) => passage)
    if (!matches.length) {
      return { answer: 'I could not find a matching public fact from the portfolio. Try asking about Sudip\'s experience, career, skills, projects, form designer, inventory lab, architecture, location, or contact details.', sources: [] }
    }

    const key = process.env.GEMINI_API_KEY
    if (!key) {
      const answer = matches.map(({ title, text }) => `${title}: ${text}`).join('\n\n')
      return { answer, sources: matches.map(({ title }) => title) }
    }
    const model = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite'
    if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) throw new ServiceUnavailableException('The portfolio assistant model is not configured correctly.')
    const now = Date.now()
    this.requests = this.requests.filter((time) => now - time < 86400000)
    if (this.requests.length >= 50 || this.requests.filter((time) => now - time < 60000).length >= 5) {
      throw new HttpException('The portfolio assistant is temporarily rate limited.', 429)
    }
    this.requests.push(now)
    let response: Response
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'Answer the visitor question using only the supplied public facts about Sudip Mohanty and his portfolio. Do not invent employers, dates, education, skills, technologies, or achievements. Give an elaborate, natural answer in 2-4 short paragraphs when the question warrants it. Keep the response concise if the question is simple.' }] },
          contents: [{ role: 'user', parts: [{ text: `Question: ${parsed.data.question}\n\nPublic facts:\n${matches.map(({ title, text }) => `${title}: ${text}`).join('\n')}` }] }],
          generationConfig: { maxOutputTokens: 700 },
        }),
      })
    } catch {
      throw new BadGatewayException('The portfolio assistant could not reach its model provider.')
    }
    if (!response.ok) throw new BadGatewayException(`The portfolio assistant provider returned HTTP ${response.status}.`)
    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new BadGatewayException('The portfolio assistant provider returned an invalid response.')
    }
    const result = responseSchema.safeParse(payload)
    const answer = result.success ? result.data.candidates?.[0]?.content?.parts.map((part) => part.text ?? '').join('').trim() : ''
    if (!answer) throw new BadGatewayException('The portfolio assistant provider returned no answer.')
    return { answer, sources: matches.map(({ title }) => title) }
  }
}
