import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  ACCOUNT,
  archive,
  deferred,
  status,
  stubApi,
  zip,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const REFRESH = 'POST /api/auth/refresh'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const TEMPLATES = 'GET /api/templates'
const EXPORT = 'GET /api/account/export'
const DELETE = 'DELETE /api/account'

const { export: exportLabels, deletion } = texts.account

const none = status(404)
const gone: Reply = status(204)
const mismatch: Reply = () => Response.json({ field: 'confirmation' }, { status: 400 })

let saved: { href: string | null; name: string; attached: boolean }[]
let blobs: Blob[]
let revoked: string[]

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const showTab = () =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
  })
const count = (calls: string[], call: string) => calls.filter((entry) => entry === call).length
const squeeze = (text: string | null) => text?.replace(/\s/g, ' ')

const startExport = (scope = screen.getByRole('main')) =>
  userEvent.click(within(scope).getByRole('button', { name: exportLabels.start }))
const trigger = () => screen.getByRole('button', { name: deletion.open })
const dialog = () => screen.getByRole('alertdialog', { name: deletion.title })
const field = () => within(dialog()).getByRole('textbox')
const submit = () => within(dialog()).getByRole('button', { name: deletion.submit })
const cancel = () => within(dialog()).getByRole('button', { name: deletion.cancel })
const items = () =>
  within(dialog())
    .getAllByRole('listitem')
    .map((item) => item.textContent)

async function open(replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, ...replies })
  const app = renderApp('/account')
  await screen.findByRole('heading', { name: texts.account.title })
  return { ...api, ...app }
}

async function openDialog(replies: Record<string, Reply> = {}) {
  const page = await open(replies)
  await userEvent.click(trigger())
  return page
}

beforeEach(() => {
  saved = []
  blobs = []
  revoked = []
  Object.assign(URL, {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob)
      return `blob:archive-${blobs.length}`
    },
    revokeObjectURL: (url: string) => {
      revoked.push(url)
    },
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({
      href: this.getAttribute('href'),
      name: this.download,
      attached: this.isConnected,
    })
  })
})

afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('AccountPage identity', () => {
  it('shows the e-mail, the plan and the linked GitHub account', async () => {
    await open()
    const main = within(screen.getByRole('main'))

    expect(main.getByText(ACCOUNT.email)).toBeInTheDocument()
    expect(main.getByText(texts.account.plans.free)).toBeInTheDocument()
    expect(main.getByText('ada-lovelace')).toBeInTheDocument()
  })

  it.each([
    ['no GitHub method', []],
    ['a method without a login', [{ provider: 'github', login: null }]],
  ])('says so with %s', async (_, signInMethods) => {
    await open({ [ME]: () => Response.json({ ...ACCOUNT, signInMethods }) })

    expect(screen.getByText(texts.account.githubUnknown)).toBeInTheDocument()
  })
})

describe('AccountPage export', () => {
  it('shows how much has arrived, then downloads the file', async () => {
    const file = archive()
    const { calls } = await open({ [EXPORT]: file.reply })

    await startExport()

    const bar = screen.getByRole('progressbar', { name: exportLabels.progress })
    expect(bar).not.toHaveAttribute('aria-valuenow')
    const announcement = screen.getByText(exportLabels.running)
    expect(announcement).toHaveAttribute('aria-live', 'polite')

    await act(async () => file.send(1_500_000))
    await settle()

    const amount = screen.getByText((_, element) =>
      Boolean(element?.tagName === 'P' && squeeze(element.textContent) === '1,5 Mo reçus'),
    )
    expect(amount.closest('[aria-live]')).toBeNull()
    expect(announcement).toHaveTextContent(exportLabels.running)
    expect(saved).toEqual([])

    await startExport()
    expect(count(calls, EXPORT)).toBe(1)

    await act(async () => file.end())
    await settle()

    expect(screen.getByText(exportLabels.done)).toBe(announcement)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(saved).toEqual([
      { href: 'blob:archive-1', name: 'export-2026-12-22.zip', attached: true },
    ])
    expect(blobs[0].size).toBe(1_500_000)
    expect(revoked).toEqual(['blob:archive-1'])
    expect(document.querySelector('a[download]')).toBeNull()
  })

  it('reports a failure and lets the export be tried again', async () => {
    const { replies } = await open({ [EXPORT]: status(500) })

    await startExport()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${exportLabels.failed} ${texts.apiErrors.server}`,
    )
    expect(saved).toEqual([])

    replies[EXPORT] = zip()
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    expect(await screen.findByText(exportLabels.done)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(saved).toHaveLength(1)
  })

  it('says that an export is already running', async () => {
    await open({ [EXPORT]: status(409) })

    await startExport()

    expect(await screen.findByRole('alert')).toHaveTextContent(exportLabels.inProgress)
  })

  it('saves nothing when the download is cut mid-way', async () => {
    const file = archive()
    await open({ [EXPORT]: file.reply })
    await startExport()
    await act(async () => file.send(10))

    await act(async () => file.cut())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${exportLabels.failed} ${texts.apiErrors.network}`,
    )
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: texts.common.retry })).toBeEnabled()
    expect(saved).toEqual([])
  })

  it('renews an expired access, then downloads', async () => {
    let expired = true
    const download = zip()
    const { calls } = await open({
      [EXPORT]: () => (expired ? new Response(null, { status: 401 }) : download()),
      [REFRESH]: () => {
        expired = false
        return new Response(null, { status: 204 })
      },
    })

    await startExport()

    expect(await screen.findByText(exportLabels.done)).toBeInTheDocument()
    expect(calls.slice(-3)).toEqual([EXPORT, REFRESH, EXPORT])
    expect(saved).toHaveLength(1)
  })

  it('is abandoned when the page is left', async () => {
    const file = archive()
    await open({ [EXPORT]: file.reply })
    const stubbed = globalThis.fetch
    let signal: AbortSignal | null | undefined
    vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
      if (path === '/api/account/export') {
        signal = init?.signal
      }
      return stubbed(path, init)
    })
    await startExport()
    expect(signal?.aborted).toBe(false)

    await userEvent.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(signal?.aborted).toBe(true)
    await act(async () => file.end())
    await settle()
    expect(saved).toEqual([])
  })
})

describe('AccountPage deletion', () => {
  it('lists what is erased and offers the export before the confirmation', async () => {
    await openDialog()

    expect(dialog()).toHaveAccessibleDescription(deletion.warning)
    expect(items()).toEqual([...deletion.account, ...deletion.portfolio])
    const exportButton = within(dialog()).getByRole('button', { name: exportLabels.start })
    expect(exportButton.compareDocumentPosition(field())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(field()).toHaveAccessibleName(`${deletion.confirmUsername} ada`)
    expect(field()).toHaveAttribute('autocomplete', 'off')
    expect(field()).toHaveAttribute('autocapitalize', 'off')
    expect(field()).toHaveAttribute('spellcheck', 'false')
  })

  it('shares the export with the page and waits for it before deleting', async () => {
    const file = archive()
    const { calls } = await open({ [EXPORT]: file.reply })
    await startExport()

    await userEvent.click(trigger())

    expect(within(dialog()).getByRole('progressbar')).toBeInTheDocument()
    await userEvent.type(field(), 'ada{Enter}')
    expect(submit()).toBeDisabled()
    expect(calls).not.toContain(DELETE)

    await act(async () => file.end())
    await settle()

    expect(within(dialog()).getByText(exportLabels.done)).toBeInTheDocument()
    expect(submit()).toBeEnabled()
    expect(count(calls, EXPORT)).toBe(1)
  })

  it('exports from the dialog', async () => {
    await openDialog({ [EXPORT]: zip() })

    await startExport(dialog())

    expect(await within(dialog()).findByText(exportLabels.done)).toBeInTheDocument()
    expect(saved).toHaveLength(1)
  })

  it.each(['', 'Ada', 'ada ', ' ada', 'ad', ACCOUNT.email])(
    'stays inactive for %j',
    async (value) => {
      const { calls } = await openDialog()

      if (value) {
        await userEvent.type(field(), value)
      }
      await userEvent.type(field(), '{Enter}')

      expect(submit()).toBeDisabled()
      expect(calls).not.toContain(DELETE)
    },
  )

  it('sends the exact confirmation', async () => {
    const { bodies } = await openDialog({ [DELETE]: gone })
    await userEvent.type(field(), 'ada')
    expect(submit()).toBeEnabled()

    await userEvent.click(submit())

    await screen.findByRole('link', { name: texts.login.signIn })
    expect(bodies).toEqual([{ confirmation: 'ada' }])
  })

  it.each([
    ['a server error', status(500), `${deletion.failed} ${texts.apiErrors.server}`],
    [
      'a rate limit',
      status(429, { 'Retry-After-accountDeletion': '42' }),
      `${deletion.failed} ${texts.apiErrors.rateLimited(42)}`,
    ],
    ['a confirmation that no longer matches', mismatch, deletion.mismatch],
  ])('keeps the account on %s, then allows another try', async (_, reply, message) => {
    const { replies, address } = await openDialog({ [DELETE]: reply })
    await userEvent.type(field(), 'ada')

    await userEvent.click(submit())

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message)
    expect(address()).toBe('/account')
    expect(screen.getByText(ACCOUNT.email, { selector: 'dd' })).toBeInTheDocument()
    expect(field()).toHaveFocus()
    expect(submit()).toBeEnabled()
    expect(cancel()).toBeEnabled()

    replies[DELETE] = gone
    await userEvent.click(submit())

    await screen.findByRole('link', { name: texts.login.signIn })
  })

  it('cannot be closed or sent twice while it runs', async () => {
    const pending = deferred()
    const { calls } = await openDialog({ [DELETE]: pending.reply })
    await userEvent.type(field(), 'ada{Enter}')

    expect(within(dialog()).getByText(deletion.deleting)).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    expect(cancel()).toBeDisabled()
    expect(field()).toHaveAttribute('readonly')
    await userEvent.keyboard('{Enter}{Escape}')
    await startExport(dialog())

    expect(dialog()).toBeInTheDocument()
    expect(count(calls, DELETE)).toBe(1)
    expect(calls).not.toContain(EXPORT)
    await act(async () => pending.resolve(new Response(null, { status: 204 })))
  })

  it('closes the session and shows no data on going back', async () => {
    const { calls } = stubApi({ [ME]: account, [DELETE]: gone })
    const { router, address } = renderApp('/')
    await screen.findByRole('heading', { name: texts.home.heading })
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await userEvent.click(trigger())

    await userEvent.type(field(), 'ada{Enter}')

    expect(await screen.findByRole('status')).toHaveTextContent(texts.login.deleted)
    expect(address()).toBe('/login')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(calls).not.toContain('POST /api/auth/logout')

    await act(() => router.navigate(-1))
    await settle()

    expect(address()).toBe('/login')
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()
    expect(screen.queryByText('ada-lovelace')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(texts.login.deleted)
    expect(document.body.style.pointerEvents).not.toBe('none')
  })

  it('keeps the final message when an older request then finds no session', async () => {
    const check = deferred()
    const { replies, address } = await openDialog({ [DELETE]: gone })
    replies[ME] = check.reply
    replies[REFRESH] = status(401)
    await showTab()
    await userEvent.type(field(), 'ada{Enter}')
    await screen.findByText(texts.login.deleted)

    await act(async () => check.resolve(new Response(null, { status: 401 })))
    await settle()

    expect(screen.getByRole('status')).toHaveTextContent(texts.login.deleted)
    expect(address()).toBe('/login')
  })

  it('gives the final message even when the session was found closed first', async () => {
    const pending = deferred()
    const { replies } = await openDialog({ [DELETE]: pending.reply })
    await userEvent.type(field(), 'ada{Enter}')
    replies[ME] = status(401)
    replies[REFRESH] = status(401)
    await showTab()
    await screen.findByText(texts.login.expired)

    await act(async () => pending.resolve(new Response(null, { status: 204 })))

    expect(screen.getByRole('status')).toHaveTextContent(texts.login.deleted)
  })
})

describe('AccountPage without a portfolio', () => {
  const replies = { [PORTFOLIO_CALL]: none, [TEMPLATES]: () => Response.json([]) }

  it('stays on the page, exports, and asks for the e-mail to delete', async () => {
    const { bodies, address } = await open({ ...replies, [EXPORT]: zip(), [DELETE]: gone })
    expect(address()).toBe('/account')

    await startExport()
    expect(await screen.findByText(exportLabels.done)).toBeInTheDocument()

    await userEvent.click(trigger())
    expect(items()).toEqual(deletion.account)
    expect(field()).toHaveAccessibleName(`${deletion.confirmEmail} ${ACCOUNT.email}`)
    await userEvent.type(field(), ACCOUNT.email.toUpperCase())
    expect(submit()).toBeDisabled()

    await userEvent.clear(field())
    await userEvent.type(field(), `${ACCOUNT.email}{Enter}`)

    expect(await screen.findByRole('status')).toHaveTextContent(texts.login.deleted)
    expect(bodies).toEqual([{ confirmation: ACCOUNT.email }])
  })
})

describe('AccountPage deletion dialog with the keyboard', () => {
  async function openWithKeyboard(replies: Record<string, Reply> = {}) {
    const user = userEvent.setup()
    await open(replies)
    trigger().focus()
    await user.keyboard('{Enter}')
    return user
  }

  it('takes the focus and keeps it inside', async () => {
    const user = await openWithKeyboard()

    expect(cancel()).toHaveFocus()
    for (let step = 0; step < 8; step += 1) {
      await user.tab()
      expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    }
    for (let step = 0; step < 8; step += 1) {
      await user.tab({ shift: true })
      expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it.each([
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Enter}')],
  ])('gives the focus back after %s and forgets what was typed', async (_, close) => {
    const user = await openWithKeyboard({ [DELETE]: status(500) })
    await user.type(field(), 'ada{Enter}')
    await within(dialog()).findByRole('alert')
    cancel().focus()

    await close(user)

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await vi.waitFor(() => expect(trigger()).toHaveFocus())

    await user.keyboard('{Enter}')

    expect(field()).toHaveValue('')
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument()
  })
})
