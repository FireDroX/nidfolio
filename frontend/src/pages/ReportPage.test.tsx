import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TurnstileOptions } from '#lib/turnstile'
import { TURNSTILE_SCRIPT_URL } from '#lib/turnstile'
import { reportTexts, type ReportTexts } from '../report/texts'
import { account, deferred, offline, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'

const CHALLENGE = 'GET /api/reports/challenge'
const SEND = 'POST /api/reports'
const PROJECT_PATH = '/report?portfolio=ada&project=game&lang=en'
const { fr, en } = reportTexts

const json =
  (body: unknown, code = 200, headers?: Record<string, string>): Reply =>
  () =>
    Response.json(body, { status: code, headers })

function api(overrides: Record<string, Reply> = {}) {
  return stubApi({
    'GET /api/auth/me': status(401),
    'POST /api/auth/refresh': status(401),
    [CHALLENGE]: json({ siteKey: 'site-key' }),
    [SEND]: status(204),
    ...overrides,
  })
}

function stubTurnstile() {
  const widgets: TurnstileOptions[] = []
  const turnstile = {
    render: vi.fn((_: HTMLElement, options: TurnstileOptions) => {
      widgets.push(options)
      return `widget-${widgets.length}`
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  }
  vi.stubGlobal('turnstile', turnstile)
  const widget = async () => {
    await waitFor(() => expect(widgets).not.toHaveLength(0))
    return widgets.at(-1)!
  }
  const solve = async (token = 'token') => {
    const { callback } = await widget()
    act(() => callback(token))
  }
  return { ...turnstile, widgets, widget, solve }
}

const reason = (texts: ReportTexts = en) => screen.getByLabelText(texts.reason.label)
const message = (texts: ReportTexts = en) => screen.getByLabelText(texts.message.label)
const email = (texts: ReportTexts = en) => screen.getByLabelText(texts.email.label)
const send = (texts: ReportTexts = en) =>
  userEvent.click(screen.getByRole('button', { name: texts.submit }))
const sent = (calls: string[]) => calls.filter((call) => call === SEND)
const scripts = () =>
  document.head.querySelectorAll<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_URL}"]`)

async function fill() {
  await userEvent.selectOptions(reason(), 'phishing')
  await userEvent.type(message(), 'Look at this')
  await userEvent.type(email(), 'grace@example.org')
}

function expectFilled() {
  expect(reason()).toHaveValue('phishing')
  expect(message()).toHaveValue('Look at this')
  expect(email()).toHaveValue('grace@example.org')
}

describe('ReportPage', () => {
  let turnstile: ReturnType<typeof stubTurnstile>

  beforeEach(() => {
    turnstile = stubTurnstile()
  })

  afterEach(() => {
    scripts().forEach((script) => script.remove())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('marks the current language', () => {
    api()
    renderApp('/report?portfolio=ada&lang=en')

    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Français' })).not.toHaveAttribute('aria-current')
  })

  it('counts the message beside it, and keeps the robot check in the page while it loads', async () => {
    api({ [CHALLENGE]: deferred().reply })
    renderApp('/report?portfolio=ada&lang=en')
    const check = screen.getByRole('group', { name: en.check.label })

    expect(message()).toHaveAccessibleDescription(en.message.counter(0, 1000))
    expect(check.querySelector('div > div:empty')).toBeInTheDocument()
    expect(within(check).getByRole('status')).toHaveTextContent(en.check.loading)

    fireEvent.change(message(), { target: { value: 'a'.repeat(1001) } })

    expect(message()).toHaveAccessibleDescription(
      `${en.message.counter(1001, 1000)} ${en.message.tooLong(1)}`,
    )
  })

  it.each([
    ['fr', fr, 'Portfolio signalé'],
    ['en', en, 'Reported portfolio'],
  ] as const)('shows the prefilled form in %s', async (language, texts, label) => {
    api()
    renderApp(`/report?portfolio=ada&lang=${language}`)

    expect(screen.getByRole('heading', { name: texts.title })).toBeInTheDocument()
    expect(screen.getByText(label).nextElementSibling).toHaveTextContent(
      'https://sites.example.test/ada',
    )
    expect(document.documentElement.lang).toBe(language)
    expect(document.title).toContain(texts.title)
    expect(reason(texts)).toHaveValue('')
    expect([...reason(texts).querySelectorAll('option')].map(({ value }) => value)).toEqual([
      '',
      'phishing',
      'malware',
      'impersonation',
      'illegal',
      'other',
    ])
    expect(email(texts)).toHaveAttribute('type', 'email')
    expect(email(texts)).toHaveAttribute('autocomplete', 'email')
    expect(email(texts)).toHaveAccessibleDescription(texts.email.hint)
    const privacy = screen.getByRole('link', { name: texts.newTab(texts.privacy) })
    expect(privacy).toHaveAttribute('href', `https://sites.example.test/privacy?lang=${language}`)
    expect(privacy).toHaveAttribute('target', '_blank')
    expect(await turnstile.widget()).toMatchObject({
      sitekey: 'site-key',
      language,
      size: 'flexible',
      theme: 'auto',
    })
  })

  it('prints no French on the English page', async () => {
    api({ [SEND]: status(500) })
    renderApp(PROJECT_PATH)
    await userEvent.type(message(), 'a'.repeat(3))
    await send()
    await turnstile.solve()
    await userEvent.selectOptions(reason(), 'other')
    await userEvent.type(email(), 'nobody')
    await send()

    const main = screen.getByRole('main')
    expect(main).toHaveTextContent(en.email.invalid)
    expect(main).toHaveTextContent('3 / 1000 characters')
    expect(main.textContent!.replace('Français', '')).not.toMatch(
      /[éèêàçù]|Signaler|Motif|facultatif|Envoyer|Réessayer/,
    )
  })

  it.each([
    [['en-GB', 'fr'], en],
    [['fr-FR', 'en'], fr],
    [['de', 'en-US'], en],
    [['de'], fr],
    [[], fr],
  ])('takes the language %j from the browser', (languages, texts) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
    api()
    renderApp('/report?portfolio=ada&lang=de')

    expect(screen.getByRole('heading', { name: texts.title })).toBeInTheDocument()
  })

  it('changes the language without losing what was typed', async () => {
    api()
    const { address, router } = renderApp(PROJECT_PATH)
    await turnstile.widget()
    await fill()

    await userEvent.click(screen.getByRole('link', { name: 'Français' }))

    expect(address()).toBe('/report?portfolio=ada&project=game&lang=fr')
    expect(router.state.historyAction).toBe('REPLACE')
    expect(reason(fr)).toHaveValue('phishing')
    expect(message(fr)).toHaveValue('Look at this')
    expect(email(fr)).toHaveValue('grace@example.org')
    await waitFor(() => expect(turnstile.widgets.at(-1)!.language).toBe('fr'))
    expect(turnstile.remove).toHaveBeenCalledWith(`widget-${turnstile.widgets.length - 1}`)
  })

  it('gives back the language of the document when left', async () => {
    api()
    document.documentElement.lang = 'fr'
    const { router } = renderApp(PROJECT_PATH)
    expect(document.documentElement.lang).toBe('en')

    await act(() => router.navigate('/login'))

    expect(document.documentElement.lang).toBe('fr')
  })

  it.each([
    '',
    '?portfolio=',
    '?portfolio=Ada',
    '?portfolio=ab',
    '?portfolio=ada%2Fabout',
    '?portfolio=ada&project=',
    '?portfolio=ada&project=My_Game',
    `?portfolio=ada&project=${'a'.repeat(61)}`,
    '?project=game',
  ])('shows no form for the target "%s"', (query) => {
    vi.stubGlobal('turnstile', undefined)
    const { calls } = api()
    renderApp(`/report${query}${query ? '&' : '?'}lang=en`)

    expect(screen.getByText(en.missingTarget)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(calls).not.toContain(CHALLENGE)
    expect(scripts()).toHaveLength(0)
  })

  it.each([
    ['an anonymous visitor', {}],
    ['a signed-in user', { 'GET /api/auth/me': account }],
    ['a session still loading', { 'GET /api/auth/me': deferred().reply }],
    ['a session in error', { 'GET /api/auth/me': status(500) }],
  ])('works for %s', async (_, replies) => {
    const { calls } = api(replies)
    const { address } = renderApp(PROJECT_PATH)
    await turnstile.solve()
    await userEvent.selectOptions(reason(), 'other')

    await send()

    expect(await screen.findByText(en.sent)).toBeInTheDocument()
    expect(address()).toBe(PROJECT_PATH)
    expect(sent(calls)).toHaveLength(1)
  })

  it('asks for a reason and a plausible address, on the first field at fault', async () => {
    const { calls } = api()
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await userEvent.type(email(), 'grace@example')

    await send()

    expect(reason()).toHaveFocus()
    expect(reason()).toHaveAccessibleDescription(en.reason.required)
    expect(email()).toHaveAttribute('aria-invalid', 'true')

    await userEvent.selectOptions(reason(), 'malware')
    await send()

    expect(email()).toHaveFocus()
    expect(email()).toHaveAccessibleDescription(`${en.email.hint} ${en.email.invalid}`)
    expect(sent(calls)).toEqual([])
  })

  it('counts the message by characters and refuses more than 1000', async () => {
    const { calls, bodies } = api()
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await userEvent.selectOptions(reason(), 'other')
    await userEvent.click(message())
    await userEvent.paste('🚩'.repeat(1001))

    expect(message()).toHaveAttribute('aria-invalid', 'true')
    expect(message()).toHaveAccessibleDescription(
      `${en.message.counter(1001, 1000)} ${en.message.tooLong(1)}`,
    )
    await send()
    expect(message()).toHaveFocus()
    expect(sent(calls)).toEqual([])

    await userEvent.clear(message())
    await userEvent.paste('🚩'.repeat(1000))
    await send()

    expect(await screen.findByText(en.sent)).toBeInTheDocument()
    expect(bodies).toHaveLength(1)
  })

  it('waits for the check to be finished', async () => {
    const { calls } = api()
    renderApp(PROJECT_PATH)
    await turnstile.widget()
    await userEvent.selectOptions(reason(), 'other')

    await send()

    expect(screen.getByRole('alert')).toHaveTextContent(en.check.unfinished)
    await turnstile.solve()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    const { 'expired-callback': expire, 'timeout-callback': timeOut } = await turnstile.widget()
    for (const lose of [expire, timeOut]) {
      await turnstile.solve()
      act(() => lose())
      await send()
      expect(screen.getByRole('alert')).toHaveTextContent(en.check.unfinished)
    }
    expect(sent(calls)).toEqual([])
  })

  it('sends the report and confirms it in place of the form', async () => {
    const { bodies } = api()
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await fill()

    await send()

    expect(await screen.findByText(en.sent)).toHaveFocus()
    expect(bodies).toEqual([
      {
        portfolio: 'ada',
        project: 'game',
        reason: 'phishing',
        message: 'Look at this',
        email: 'grace@example.org',
        turnstileToken: 'token',
      },
    ])
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: en.back })).toHaveAttribute(
      'href',
      'https://sites.example.test/ada/projects/game',
    )
    expect(turnstile.remove).toHaveBeenCalledWith('widget-1')
  })

  it('sends nothing for the optional fields left blank', async () => {
    const { bodies } = api()
    renderApp('/report?portfolio=ada&lang=en')
    await turnstile.solve()
    await userEvent.selectOptions(reason(), 'illegal')
    await userEvent.type(message(), '   ')

    await send()

    await screen.findByText(en.sent)
    expect(bodies).toEqual([
      {
        portfolio: 'ada',
        project: null,
        reason: 'illegal',
        message: null,
        email: null,
        turnstileToken: 'token',
      },
    ])
  })

  it.each([
    [
      'a refused check',
      json({ error: 'x', code: 'challenge_failed' }, 400),
      en.errors.challengeFailed,
    ],
    [
      'an unavailable check',
      json({ error: 'x', code: 'challenge_unavailable' }, 503),
      en.errors.challengeUnavailable,
    ],
    [
      'the rate limit',
      status(429, { 'Retry-After': '42' }),
      en.errors.rateLimited(42),
    ],
    ['a rate limit without delay', status(429), en.errors.rateLimited()],
    ['a network failure', offline, en.errors.network],
    ['a refused field', json({ error: 'x', field: 'reason' }, 400), en.errors.invalid],
    ['a server error', status(500), en.errors.server],
    ['another refusal', status(403), en.errors.server],
  ])('keeps what was typed after %s and renews the check', async (_, reply, text) => {
    const { calls, replies } = api({ [SEND]: reply })
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await fill()

    await send()

    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expectFilled()
    expect(turnstile.reset).toHaveBeenCalledWith('widget-1')

    await send()
    expect(screen.getByRole('alert')).toHaveTextContent(en.check.unfinished)
    expect(sent(calls)).toHaveLength(1)

    replies[SEND] = status(204)
    await turnstile.solve('next-token')
    await send()
    expect(await screen.findByText(en.sent)).toBeInTheDocument()
  })

  it('shows the address refused by the server on its field', async () => {
    const { calls } = api({ [SEND]: json({ error: 'x', field: 'email' }, 400) })
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await fill()

    await send()

    await waitFor(() => expect(email()).toHaveFocus())
    expect(email()).toHaveAccessibleDescription(`${en.email.hint} ${en.email.invalid}`)
    expectFilled()

    await turnstile.solve()
    await send()
    expect(sent(calls)).toHaveLength(1)

    await userEvent.type(email(), 'x')
    expect(email()).toHaveAttribute('aria-invalid', 'false')
  })

  it('sends once while a report is on its way', async () => {
    const answer = deferred()
    const { calls } = api({ [SEND]: answer.reply })
    renderApp(PROJECT_PATH)
    await turnstile.solve()
    await userEvent.selectOptions(reason(), 'other')

    await send()
    const button = screen.getByRole('button', { name: en.sending })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    expect(sent(calls)).toHaveLength(1)

    await act(async () => answer.resolve(new Response(null, { status: 204 })))
    expect(screen.getByText(en.sent)).toBeInTheDocument()
  })

  it('offers to restart a check that failed', async () => {
    api()
    renderApp(PROJECT_PATH)
    const { 'error-callback': fail } = await turnstile.widget()
    await fill()

    act(() => void fail())

    expect(screen.getByRole('alert')).toHaveTextContent(en.check.failed)
    const renders = turnstile.widgets.length
    await userEvent.click(screen.getByRole('button', { name: en.check.retry }))

    await waitFor(() => expect(turnstile.widgets.length).toBe(renders + 1))
    expect(turnstile.remove).toHaveBeenCalledWith(`widget-${renders}`)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectFilled()
  })

  it('retries the challenge request and keeps what was typed', async () => {
    const { replies } = api({ [CHALLENGE]: offline })
    renderApp(PROJECT_PATH)
    expect(await screen.findByRole('alert')).toHaveTextContent(en.check.failed)
    await fill()

    replies[CHALLENGE] = json({ siteKey: 'site-key' })
    await userEvent.click(screen.getByRole('button', { name: en.check.retry }))

    expect(await turnstile.widget()).toMatchObject({ sitekey: 'site-key' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectFilled()
  })

  it('loads the widget script on demand and can load it again after a failure', async () => {
    vi.stubGlobal('turnstile', undefined)
    api()
    renderApp(PROJECT_PATH)
    await waitFor(() => expect(scripts()).toHaveLength(1))
    await fill()

    act(() => void scripts()[0].dispatchEvent(new Event('error')))

    expect(await screen.findByRole('alert')).toHaveTextContent(en.check.failed)
    expect(scripts()).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: en.check.retry }))
    await waitFor(() => expect(scripts()).toHaveLength(1))

    const loaded = stubTurnstile()
    act(() => void scripts()[0].dispatchEvent(new Event('load')))

    expect(await loaded.widget()).toMatchObject({ sitekey: 'site-key' })
    expectFilled()
  })
})
