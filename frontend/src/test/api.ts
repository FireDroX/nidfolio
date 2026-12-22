import { vi } from 'vitest'

export type Reply = () => Response | Promise<Response>

export const ACCOUNT = { id: 1, email: 'ada@example.org', role: 'user', plan: 'free' }

export const account: Reply = () => Response.json(ACCOUNT)

export const PORTFOLIO = {
  username: 'ada',
  status: 'draft',
  displayName: 'ada',
  headline: { fr: 'Bienvenue sur mon portfolio' },
  defaultLocale: 'fr',
  url: 'https://sites.example.test/ada',
  template: { slug: 'minimal', name: 'Minimal' },
}

export const portfolio: Reply = () => Response.json(PORTFOLIO)

export function status(code: number, headers?: Record<string, string>): Reply {
  return () => new Response(null, { status: code, headers })
}

export const offline: Reply = () => Promise.reject(new TypeError('Failed to fetch'))

export function stubApi(overrides: Record<string, Reply>) {
  const replies: Record<string, Reply> = { 'GET /api/portfolio': portfolio, ...overrides }
  const calls: string[] = []
  const bodies: unknown[] = []
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${path}`
    calls.push(call)
    if (typeof init?.body === 'string') {
      bodies.push(JSON.parse(init.body))
    }
    const reply = replies[call]
    if (!reply) {
      throw new Error(`No reply for ${call}`)
    }
    return reply()
  })
  return { calls, replies, bodies }
}

export function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { reply: () => promise, resolve }
}
