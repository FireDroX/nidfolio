import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  ACCOUNT,
  deferred,
  offline,
  status,
  stubApi,
  type Reply,
} from '../../test/api'
import { renderApp } from '../../test/app'
import { texts } from '../../texts'

const ME = 'GET /api/auth/me'
const REFRESH = 'POST /api/auth/refresh'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const SEND = 'POST /api/feedback'

const labels = texts.feedback
const trigger = () => screen.getByRole('button', { name: labels.open })
const noTrigger = () =>
  expect(screen.queryByRole('button', { name: labels.open })).not.toBeInTheDocument()
const dialog = () => screen.getByRole('alertdialog')
const inDialog = () => within(dialog())
const field = () => inDialog().getByRole('textbox', { name: labels.message })
const submitButton = () => inDialog().getByRole('button', { name: labels.submit })
const cancelButton = () => inDialog().getByRole('button', { name: labels.cancel })
const attached = () => [...dialog().querySelectorAll('dd')].map((entry) => entry.textContent)
const sends = (calls: string[]) => calls.filter((call) => call === SEND).length

async function openForm(replies: Record<string, Reply> = {}, path = '/account') {
  const api = stubApi({ [ME]: account, [SEND]: status(204), ...replies })
  const app = renderApp(path)
  await userEvent.click(await screen.findByRole('button', { name: labels.open }))
  return { ...api, ...app }
}

async function write(text: string) {
  await userEvent.click(field())
  await userEvent.paste(text)
}

async function send(text: string) {
  await write(text)
  await userEvent.click(submitButton())
}

async function expectConfirmation() {
  const confirmation = await inDialog().findByText(labels.sent)
  await waitFor(() => expect(confirmation).toHaveFocus())
}

describe('FeedbackDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    '/',
    '/profile',
    '/path',
    '/skills',
    '/projects',
    '/projects/import',
    '/appearance',
    '/account',
    '/unknown-address',
  ])('is offered in the navigation of %s', async (path) => {
    stubApi({ [ME]: account })
    const { address } = renderApp(path)

    const button = await screen.findByRole('button', { name: labels.open })

    expect(screen.getByRole('navigation', { name: texts.layout.navigation })).toContainElement(
      button,
    )
    expect(address()).toBe(path)
  })

  it.each([
    ['/onboarding', { [ME]: account, [PORTFOLIO_CALL]: status(404) }],
    ['/admin', { [ME]: () => Response.json({ ...ACCOUNT, role: 'admin' }) }],
  ] as [string, Record<string, Reply>][])('is offered on %s', async (path, replies) => {
    stubApi(replies)
    const { address } = renderApp(path)

    expect(await screen.findByRole('button', { name: labels.open })).toBeInTheDocument()
    expect(address()).toBe(path)
  })

  it('is absent from the sign-in page', async () => {
    stubApi({ [ME]: status(401), [REFRESH]: status(401) })
    renderApp('/login')

    await screen.findByRole('link', { name: texts.login.signIn })
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())

    noTrigger()
  })

  it('is absent from the report page, even with a session', async () => {
    const { calls } = stubApi({ [ME]: account, 'GET /api/reports/challenge': status(500) })
    renderApp('/report?portfolio=ada')

    await waitFor(() => expect(calls).toContain(ME))

    noTrigger()
  })

  it('shows and sends the page without its parameters, with the account', async () => {
    const { bodies } = await openForm({}, '/account?tab=1#top')

    expect(dialog()).toHaveAccessibleName(labels.title)
    expect(dialog()).toHaveAccessibleDescription(labels.description)
    expect(field()).toHaveFocus()
    expect(field()).toHaveAttribute('dir', 'auto')
    expect(inDialog().getByText(labels.attached)).toBeInTheDocument()
    expect(attached()).toEqual(['/account', `@ada, ${ACCOUNT.email}`])

    await send('Bonjour')

    await expectConfirmation()
    expect(bodies).toEqual([{ message: 'Bonjour', page: '/account' }])
  })

  it('shows and sends the browser and the system', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0',
    )
    const { bodies } = await openForm()

    expect(attached()).toEqual(['/account', 'Firefox 142', 'Linux', `@ada, ${ACCOUNT.email}`])

    await send('Bonjour')

    await expectConfirmation()
    expect(bodies).toEqual([
      { message: 'Bonjour', page: '/account', browser: 'Firefox 142', system: 'Linux' },
    ])
  })

  it('shows only the e-mail of an account without a portfolio', async () => {
    await openForm({ [PORTFOLIO_CALL]: status(404) })

    expect(attached()).toEqual(['/account', ACCOUNT.email])
  })

  it.each([
    ['', labels.required],
    ['  \n ', labels.required],
    ['a'.repeat(1001), texts.form.tooLong(1)],
  ])('sends nothing for the message %j', async (message, error) => {
    const { calls } = await openForm()

    if (message) {
      await write(message)
    }
    await userEvent.click(submitButton())

    expect(field()).toHaveFocus()
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription(expect.stringContaining(error))
    expect(field()).toHaveAccessibleDescription(
      expect.stringContaining(texts.form.counter([...message].length, 1000)),
    )
    expect(sends(calls)).toBe(0)
  })

  it('accepts 1000 characters, an emoji counting as one, and sends them as typed', async () => {
    const { bodies } = await openForm()
    const message = `  ${'é'.repeat(995)}🎮  `

    await send(message)

    await expectConfirmation()
    expect(bodies).toEqual([{ message, page: '/account' }])
  })

  it.each([
    ['a rate limit', status(429, { 'Retry-After': '120' }), texts.apiErrors.rateLimited(120)],
    [
      'a refused message',
      () => Response.json({ field: 'message' }, { status: 400 }),
      texts.form.refused,
    ],
    [
      'a refused page',
      () => Response.json({ field: 'page' }, { status: 400 }),
      texts.apiErrors.unexpected,
    ],
    ['a network failure', offline, texts.apiErrors.network],
    ['a server failure', status(500), texts.apiErrors.server],
  ])('keeps the text after %s and sends it again', async (_, reply, error) => {
    const { calls, bodies, replies } = await openForm({ [SEND]: reply })

    await send('Bonjour')

    expect(await inDialog().findByText(error)).toBeInTheDocument()
    expect(field()).toHaveValue('Bonjour')

    replies[SEND] = status(204)
    await userEvent.click(submitButton())

    await expectConfirmation()
    expect(sends(calls)).toBe(2)
    expect(bodies).toEqual([
      { message: 'Bonjour', page: '/account' },
      { message: 'Bonjour', page: '/account' },
    ])
  })

  it('sends one message for a double click and cannot be left while sending', async () => {
    const pending = deferred()
    const { calls } = await openForm({ [SEND]: pending.reply })
    await write('Bonjour')

    await userEvent.dblClick(submitButton())
    await userEvent.click(field())
    await userEvent.keyboard('{Escape}')

    expect(sends(calls)).toBe(1)
    expect(inDialog().getByText(labels.sending)).toHaveAttribute('role', 'status')
    expect(field()).toHaveAttribute('readonly')
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true')
    expect(cancelButton()).toBeDisabled()

    pending.resolve(new Response(null, { status: 204 }))

    await expectConfirmation()
    expect(sends(calls)).toBe(1)
  })

  it('confirms the sending and opens an empty form again', async () => {
    await openForm()
    await send('Bonjour')
    await expectConfirmation()
    expect(inDialog().queryByRole('textbox')).not.toBeInTheDocument()

    await userEvent.click(inDialog().getByRole('button', { name: labels.close }))

    await waitFor(() => expect(trigger()).toHaveFocus())
    await userEvent.click(trigger())
    expect(field()).toHaveValue('')
    expect(inDialog().queryByText(labels.sent)).not.toBeInTheDocument()
  })

  it('keeps the draft across pages and forgets the previous error', async () => {
    const { address } = await openForm({ [SEND]: offline })
    await send('Brouillon')
    await inDialog().findByRole('alert')
    await userEvent.click(cancelButton())

    await userEvent.click(screen.getByRole('link', { name: texts.layout.home }))
    await screen.findByRole('heading', { name: texts.home.heading })
    await userEvent.click(trigger())

    expect(address()).toBe('/')
    expect(field()).toHaveValue('Brouillon')
    expect(attached()[0]).toBe('/')
    expect(inDialog().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('is used with the keyboard alone and gives the focus back', async () => {
    const { calls } = stubApi({ [ME]: account, [SEND]: status(204) })
    renderApp('/account')
    ;(await screen.findByRole('button', { name: labels.open })).focus()

    await userEvent.keyboard('{Enter}')
    expect(field()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(trigger()).toHaveFocus())

    await userEvent.keyboard('{Enter}')
    await userEvent.tab()
    expect(cancelButton()).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(trigger()).toHaveFocus())

    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('Bonjour')
    await userEvent.tab()
    await userEvent.tab()
    expect(submitButton()).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expectConfirmation()
    await userEvent.tab()
    expect(inDialog().getByRole('button', { name: labels.close })).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(trigger()).toHaveFocus())
    expect(sends(calls)).toBe(1)
  })

  it('renews an expired access and sends the message', async () => {
    const { calls, replies } = await openForm()
    replies[SEND] = status(401)
    replies[REFRESH] = () => {
      replies[SEND] = status(204)
      return new Response(null, { status: 204 })
    }

    await send('Bonjour')

    await expectConfirmation()
    expect(sends(calls)).toBe(2)
    expect(calls.filter((call) => call === REFRESH)).toHaveLength(1)
  })
})
