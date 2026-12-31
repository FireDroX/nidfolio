import { vi } from 'vitest'
import type { Template } from '#api/portfolio'

export type Reply = () => Response | Promise<Response>

export const ACCOUNT = {
  id: 1,
  email: 'ada@example.org',
  role: 'user',
  plan: 'free',
  signInMethods: [{ provider: 'github', login: 'ada-lovelace' }],
}

export const account: Reply = () => Response.json(ACCOUNT)

export const MINIMAL = {
  slug: 'minimal',
  name: 'Minimal',
  defaults: {
    mode: 'auto',
    colors: {
      dark: {
        bg: '#131417',
        surface: '#1d1f24',
        ink: '#eceef2',
        muted: '#a2a7b3',
        accent: '#9aa8ff',
      },
      light: {
        bg: '#ffffff',
        surface: '#f3f4f7',
        ink: '#14161c',
        muted: '#5b606d',
        accent: '#2a3bd0',
      },
    },
    fonts: { display: 'inter', text: 'inter' },
  },
} satisfies Template

export const PORTFOLIO = {
  username: 'ada',
  status: 'draft',
  displayName: 'ada',
  headline: { fr: 'Bienvenue sur mon portfolio' },
  defaultLocale: 'fr',
  url: 'https://sites.example.test/ada',
  template: MINIMAL,
  config: { version: 1 },
  firstPublishedAt: null,
}

export const portfolio: Reply = () => Response.json(PORTFOLIO)

export function status(code: number, headers?: Record<string, string>): Reply {
  return () => new Response(null, { status: code, headers })
}

export const offline: Reply = () => Promise.reject(new TypeError('Failed to fetch'))

const homePreview: Reply = () =>
  Response.json(
    {
      url: 'https://sites.example.test/_preview/draft',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    },
    { status: 201 },
  )

export function stubApi(overrides: Record<string, Reply>) {
  const replies: Record<string, Reply> = {
    'GET /api/portfolio': portfolio,
    'GET /api/portfolio/views': () => Response.json({ days: 30, total: 0 }),
    'PUT /api/portfolio/link-copy': status(204),
    'GET /api/portfolio/path-steps': () => Response.json([]),
    'GET /api/portfolio/skills': () => Response.json([]),
    'GET /api/portfolio/projects': () => Response.json([]),
    'GET /api/cv-imports': () => Response.json({ available: false, model: null }),
    'GET /api/cv-imports/proposal': () => Response.json({ proposal: null, expiresAt: null }),
    'GET /api/cv-imports/previous-version': () => Response.json({ previousVersion: null }),
    'POST /api/portfolio/preview': homePreview,
    'GET /api/admin/milestones': () =>
      Response.json({
        accounts: 1,
        published: 0,
        publishedUndated: 0,
        medianSecondsToPublish: null,
        linkCopied: 0,
        medianSecondsToLinkCopy: null,
      }),
    'GET /api/admin/ai-usage': () => Response.json({ usage: null }),
    'GET /api/admin/feedback?status=open&page=1': () =>
      Response.json({ items: [], total: 0, page: 1, pageSize: 20 }),
    ...overrides,
  }
  const calls: string[] = []
  const bodies: unknown[] = []
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${path}`
    calls.push(call)
    const reply = replies[call]
    if (init?.body && reply !== homePreview) {
      bodies.push(typeof init.body === 'string' ? JSON.parse(init.body) : init.body)
    }
    if (!reply) {
      throw new Error(`No reply for ${call}`)
    }
    return reply()
  })
  return { calls, replies, bodies }
}

export const writes = (calls: string[]) =>
  calls.filter((call) => !call.startsWith('GET ') && call !== 'POST /api/portfolio/preview')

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
