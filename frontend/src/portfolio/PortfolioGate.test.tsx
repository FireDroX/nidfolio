import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  deferred,
  offline,
  portfolio,
  PORTFOLIO,
  status,
  stubApi,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const TEMPLATES = 'GET /api/templates'
const LOGOUT = 'POST /api/auth/logout'

const none = status(404)
const templates: Reply = () => Response.json([{ slug: 'minimal', name: 'Minimal' }])

const heading = (name: string) => screen.findByRole('heading', { name })
const onboarding = () => heading(texts.onboarding.username.heading)
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const showTab = (visibility: DocumentVisibilityState = 'visible') =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility)
    document.dispatchEvent(new Event('visibilitychange'))
  })
const portfolioReads = (calls: string[]) => calls.filter((call) => call === PORTFOLIO_CALL)

describe('PortfolioGate', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each(['/', '/nowhere', '/onboarding'])(
    'leads %s to the onboarding without a portfolio',
    async (path) => {
      stubApi({ [ME]: account, [PORTFOLIO_CALL]: none, [TEMPLATES]: templates })
      const { address } = renderApp(path)

      await onboarding()

      expect(address()).toBe('/onboarding')
      expect(screen.getByRole('button', { name: texts.layout.signOut })).toBeEnabled()
    },
  )

  it('shows the account page without a portfolio', async () => {
    stubApi({ [ME]: account, [PORTFOLIO_CALL]: none })
    const { address } = renderApp('/account')

    await heading(texts.account.title)

    expect(address()).toBe('/account')
  })

  it('goes from the onboarding to the account page and back without a portfolio', async () => {
    stubApi({ [ME]: account, [PORTFOLIO_CALL]: none, [TEMPLATES]: templates })
    const { address } = renderApp('/onboarding')
    await onboarding()
    const links = () =>
      within(screen.getByRole('navigation'))
        .getAllByRole('link')
        .map((link) => link.textContent)
    expect(links()).toEqual([texts.layout.onboarding, texts.layout.account])

    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await heading(texts.account.title)
    expect(address()).toBe('/account')

    await userEvent.click(screen.getByRole('link', { name: texts.layout.onboarding }))
    await onboarding()
    expect(address()).toBe('/onboarding')
  })

  it.each(['/onboarding', '/onboarding/', '/Onboarding'])(
    'makes %s unreachable with a portfolio',
    async (path) => {
      const { calls } = stubApi({ [ME]: account })
      const { address } = renderApp(path)

      await heading(texts.home.heading)

      expect(address()).toBe('/')
      expect(screen.getByRole('navigation')).toBeInTheDocument()
      expect(calls).not.toContain(TEMPLATES)
    },
  )

  it('does not let the browser history reach the onboarding with a portfolio', async () => {
    stubApi({ [ME]: account })
    const { router, address } = renderApp('/account')
    await heading(texts.account.title)

    await act(() => router.navigate('/onboarding'))

    await heading(texts.home.heading)
    expect(address()).toBe('/')
  })

  it('reads the portfolio once, then keeps it across pages', async () => {
    const { calls } = stubApi({ [ME]: account })
    renderApp('/')
    await heading(texts.home.heading)
    calls.length = 0

    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await heading(texts.account.title)
    await showTab()
    await settle()

    expect(portfolioReads(calls)).toEqual([])
  })

  it('shows a loading status while reading the portfolio', async () => {
    stubApi({ [ME]: account, [PORTFOLIO_CALL]: deferred().reply })
    renderApp('/account')
    await settle()

    expect(screen.getByRole('status')).toHaveTextContent(texts.common.loading)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a rate limit', status(429, { 'Retry-After': '8' }), texts.apiErrors.rateLimited(8)],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s and retries', async (_, reply, message) => {
    const { replies } = stubApi({ [ME]: account, [PORTFOLIO_CALL]: reply })
    const { address } = renderApp('/account')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(address()).toBe('/account')

    replies[PORTFOLIO_CALL] = portfolio
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    await heading(texts.account.title)
  })

  it('can sign out when the portfolio cannot be read', async () => {
    const { replies } = stubApi({
      [ME]: account,
      [PORTFOLIO_CALL]: status(500),
      [LOGOUT]: status(500),
    })
    const { address } = renderApp('/account')
    const signOut = await screen.findByRole('button', { name: texts.layout.signOut })

    await userEvent.click(signOut)

    expect(await screen.findByText(texts.layout.signOutFailed, { exact: false })).toBeVisible()
    expect(signOut).toBeEnabled()

    replies[LOGOUT] = status(204)
    await userEvent.click(signOut)

    await screen.findByRole('link', { name: texts.login.signIn })
    expect(address()).toBe('/login')
  })

  it('leaves the onboarding when the portfolio was created in another tab', async () => {
    const { replies } = stubApi({ [ME]: account, [PORTFOLIO_CALL]: none, [TEMPLATES]: templates })
    const { address } = renderApp('/onboarding')
    await onboarding()

    replies[PORTFOLIO_CALL] = portfolio
    await showTab()

    await heading(texts.home.heading)
    expect(address()).toBe('/')
    expect(screen.getByText(PORTFOLIO.url)).toBeInTheDocument()
  })

  it.each([
    ['a network failure', offline],
    ['a server error', status(500)],
    ['still no portfolio', none],
  ])('stays on the onboarding when the silent reading meets %s', async (_, reply) => {
    const { calls, replies } = stubApi({
      [ME]: account,
      [PORTFOLIO_CALL]: none,
      [TEMPLATES]: templates,
    })
    const { address } = renderApp('/onboarding')
    await onboarding()
    await userEvent.type(screen.getByLabelText(texts.onboarding.username.label), ' ')
    replies['GET /api/portfolio/username-availability?username=%20'] = () =>
      Response.json({ status: 'invalid' })

    replies[PORTFOLIO_CALL] = reply
    calls.length = 0
    await showTab()
    await settle()

    expect(portfolioReads(calls)).toHaveLength(1)
    expect(address()).toBe('/onboarding')
    expect(screen.getByLabelText(texts.onboarding.username.label)).toHaveValue(' ')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not read anything while the tab is hidden', async () => {
    const { calls } = stubApi({ [ME]: account, [PORTFOLIO_CALL]: none, [TEMPLATES]: templates })
    renderApp('/onboarding')
    await onboarding()
    calls.length = 0

    await showTab('hidden')

    expect(calls).toEqual([])
  })

  it('asks to sign in when the session is lost while reading the portfolio', async () => {
    stubApi({
      [ME]: account,
      [PORTFOLIO_CALL]: status(401),
      'POST /api/auth/refresh': status(401),
    })
    const { address } = renderApp('/account')

    await screen.findByRole('link', { name: texts.login.signIn })

    expect(address()).toBe('/login?redirect=%2Faccount')
  })
})
