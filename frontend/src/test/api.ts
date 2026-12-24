import { vi } from 'vitest'

export type Reply = () => Response | Promise<Response>

export const ACCOUNT = {
  id: 1,
  email: 'ada@example.org',
  role: 'user',
  plan: 'free',
  signInMethods: [{ provider: 'github', login: 'ada-lovelace' }],
}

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
    if (init?.body) {
      bodies.push(typeof init.body === 'string' ? JSON.parse(init.body) : init.body)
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

export function archive(name = 'export-2026-12-22.zip') {
  let body!: ReadableStreamDefaultController<Uint8Array>
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      body = controller
    },
  })
  const headers = {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${name}"`,
  }
  return {
    reply: () => new Response(stream, { headers }),
    send: (bytes: number) => body.enqueue(new Uint8Array(bytes)),
    end: () => body.close(),
    cut: () => body.error(new TypeError('terminated')),
  }
}

export function zip(bytes = 3): Reply {
  return () => {
    const file = archive()
    file.send(bytes)
    file.end()
    return file.reply()
  }
}
