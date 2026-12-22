import { vi } from 'vitest'

export type Reply = () => Response | Promise<Response>

export const ACCOUNT = { id: 1, email: 'ada@example.org', role: 'user', plan: 'free' }

export const account: Reply = () => Response.json(ACCOUNT)

export function status(code: number, headers?: Record<string, string>): Reply {
  return () => new Response(null, { status: code, headers })
}

export const offline: Reply = () => Promise.reject(new TypeError('Failed to fetch'))

export function stubApi(replies: Record<string, Reply>) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${path}`
    calls.push(call)
    const reply = replies[call]
    if (!reply) {
      throw new Error(`No reply for ${call}`)
    }
    return reply()
  })
  return { calls, replies }
}

export function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { reply: () => promise, resolve }
}
