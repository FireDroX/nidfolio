import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  ACCOUNT,
  deferred,
  offline,
  PORTFOLIO,
  status,
  stubApi,
} from './test/api'
import { renderApp } from './test/app'
import { texts } from './texts'

const ME = 'GET /api/auth/me'
const REFRESH = 'POST /api/auth/refresh'
const LOGOUT = 'POST /api/auth/logout'

const heading = (name: string) => screen.findByRole('heading', { name })
const signOutButton = () => screen.getByRole('button', { name: texts.layout.signOut })
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const restoreFromCache = () =>
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })

const showTab = (visibility: DocumentVisibilityState = 'visible') =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility)
    document.dispatchEvent(new Event('visibilitychange'))
  })

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    ['/', '/login?redirect=%2F'],
    ['/account?tab=1#top', '/login?redirect=%2Faccount%3Ftab%3D1%23top'],
    ['/nowhere', '/login?redirect=%2Fnowhere'],
  ])('asks to sign in before showing %s', async (path, expected) => {
    stubApi({ [ME]: status(401), [REFRESH]: status(401) })
    const { address } = renderApp(path)

    const link = await screen.findByRole('link', { name: texts.login.signIn })

    expect(address()).toBe(expected)
    expect(link).toHaveAttribute('href', `/api/auth/github?${expected.split('?')[1]}`)
    expect(screen.queryByText(texts.login.expired)).not.toBeInTheDocument()
  })

  it('shows a loading status without any data', () => {
    stubApi({ [ME]: deferred().reply })
    renderApp('/account')

    expect(screen.getByRole('status')).toHaveTextContent(texts.common.loading)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByText('Atelier')).toBeInTheDocument()
  })

  it('shows the account', async () => {
    stubApi({ [ME]: account })
    renderApp('/account')

    await heading(texts.account.title)

    expect(within(screen.getByRole('main')).getByText(ACCOUNT.email)).toBeInTheDocument()
    expect(screen.getByText(texts.account.plans.free)).toBeInTheDocument()
    expect(document.title).toBe(texts.pageTitle(texts.account.title, 'Atelier'))
  })

  it('renews an expired access without asking to sign in', async () => {
    let expired = true
    stubApi({
      [ME]: () => (expired ? new Response(null, { status: 401 }) : account()),
      [REFRESH]: () => {
        expired = false
        return new Response(null, { status: 204 })
      },
    })
    const { address } = renderApp('/account')

    await heading(texts.account.title)
    expect(address()).toBe('/account')
  })

  it.each([
    ['with', {}, '/'],
    ['without', { 'GET /api/portfolio': status(404) }, '/onboarding'],
  ])('links the legal pages %s a portfolio', async (_, replies, path) => {
    stubApi({ [ME]: account, 'GET /api/templates': () => Response.json([]), ...replies })
    renderApp(path)
    await screen.findByRole('navigation')

    const footer = within(await screen.findByRole('contentinfo'))

    expect(footer.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      ['legal', 'privacy', 'terms'].map((page) => `https://sites.example.test/${page}?lang=fr`),
    )
  })

  it('shows a dashboard 404 for an unknown page', async () => {
    stubApi({ [ME]: account })
    const { address } = renderApp('/nowhere')

    await heading(texts.notFound.title)

    expect(screen.getByRole('navigation')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: texts.notFound.backHome }))
    await heading(texts.home.heading)
    expect(address()).toBe('/')
  })

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a refusal', status(403), texts.apiErrors.forbidden],
    ['a missing resource', status(404), texts.apiErrors.notFound],
    ['a rate limit', status(429, { 'Retry-After': '8' }), texts.apiErrors.rateLimited(8)],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s and retries', async (_, reply, message) => {
    const { replies } = stubApi({ [ME]: reply })
    const { address } = renderApp('/account')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(address()).toBe('/account')

    replies[ME] = account
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))
    await heading(texts.account.title)
  })

  it('returns to sign-in with a message when the menu finds the session expired', async () => {
    const { calls, replies } = stubApi({ [ME]: account })
    const { address } = renderApp('/')
    await heading(texts.home.heading)

    replies[ME] = status(401)
    replies[REFRESH] = status(401)
    calls.length = 0
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await settle()

    expect(screen.getByRole('status')).toHaveTextContent(texts.login.expired)
    expect(address()).toBe('/login?redirect=%2Faccount')
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()
    await showTab()
    await settle()
    expect(calls).toEqual([ME, REFRESH])
  })

  it('notices an expired session when the tab becomes visible again', async () => {
    const { calls, replies } = stubApi({ [ME]: account })
    const { address } = renderApp('/account')
    await heading(texts.account.title)

    replies[ME] = status(401)
    replies[REFRESH] = status(401)
    calls.length = 0
    await showTab()
    await settle()

    expect(screen.getByRole('status')).toHaveTextContent(texts.login.expired)
    expect(address()).toBe('/login?redirect=%2Faccount')
    expect(calls).toEqual([ME, REFRESH])
  })

  it('does not check anything while the tab is hidden', async () => {
    const { calls } = stubApi({ [ME]: account })
    renderApp('/')
    await heading(texts.home.heading)
    calls.length = 0

    await showTab('hidden')

    expect(calls).toEqual([])
  })

  it.each([
    ['a network failure', { [ME]: offline }],
    ['a rate limit', { [ME]: status(429) }],
    ['a server error', { [ME]: status(500) }],
    ['an abort', { [ME]: () => Promise.reject(new DOMException('aborted', 'AbortError')) }],
    ['a refresh outage', { [ME]: status(401), [REFRESH]: status(500) }],
  ])('keeps the page when the background check meets %s', async (_, outage) => {
    const { calls, replies } = stubApi({ [ME]: account })
    const { address } = renderApp('/')
    await heading(texts.home.heading)

    Object.assign(replies, outage)
    calls.length = 0
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await settle()

    expect(address()).toBe('/account')
    expect(within(screen.getByRole('main')).getByText(ACCOUNT.email)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(calls).toEqual(Object.keys(outage))
  })

  it('keeps the data on screen while checking, then updates it', async () => {
    const { replies } = stubApi({ [ME]: account })
    renderApp('/account')
    await heading(texts.account.title)

    const check = deferred()
    replies[ME] = check.reply
    await showTab()

    expect(screen.getByText(texts.account.plans.free)).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await act(async () => check.resolve(Response.json({ ...ACCOUNT, plan: 'pro' })))

    expect(await screen.findByText(texts.account.plans.pro)).toBeInTheDocument()
  })

  it('ignores a check overtaken by a newer one', async () => {
    const older = deferred()
    const { replies } = stubApi({ [ME]: account })
    renderApp('/account')
    await heading(texts.account.title)

    replies[ME] = older.reply
    await showTab()
    replies[ME] = () => Response.json({ ...ACCOUNT, plan: 'pro' })
    await showTab()
    await act(async () => older.resolve(Response.json(ACCOUNT)))
    await settle()

    expect(screen.getByText(texts.account.plans.pro)).toBeInTheDocument()
  })

  it('ignores a check that answers after sign-out', async () => {
    const check = deferred()
    const { replies } = stubApi({ [ME]: account, [LOGOUT]: status(204) })
    const { address } = renderApp('/account')
    await heading(texts.account.title)

    replies[ME] = check.reply
    await showTab()
    await userEvent.click(signOutButton())
    await act(async () => check.resolve(Response.json(ACCOUNT)))
    await settle()

    expect(address()).toBe('/login')
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()
  })

  it('sends no refresh while signing out', async () => {
    const logout = deferred()
    const { calls, replies } = stubApi({ [ME]: account, [LOGOUT]: logout.reply })
    const { address } = renderApp('/')
    await heading(texts.home.heading)

    await userEvent.click(signOutButton())
    replies[ME] = status(401)
    calls.length = 0
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await settle()

    expect(calls).toEqual([ME])
    expect(address()).toBe('/account')

    await act(async () => logout.resolve(new Response(null, { status: 204 })))
    expect(address()).toBe('/login')
    expect(screen.getByRole('status')).toHaveTextContent(texts.login.signedOut)
  })

  it('closes the session and shows no data on going back', async () => {
    const { calls } = stubApi({ [ME]: account, [LOGOUT]: status(204) })
    const { router, address } = renderApp('/')
    await heading(texts.home.heading)
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    await heading(texts.account.title)

    await userEvent.click(signOutButton())

    expect(await screen.findByRole('status')).toHaveTextContent(texts.login.signedOut)
    expect(calls).toContain(LOGOUT)
    expect(address()).toBe('/login')

    await act(() => router.navigate(-1))

    expect(address()).toBe('/login')
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()
  })

  it('stays signed in and says so when signing out fails', async () => {
    const { replies } = stubApi({ [ME]: account, [LOGOUT]: status(500) })
    const { address } = renderApp('/account')
    await heading(texts.account.title)

    await userEvent.click(signOutButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${texts.layout.signOutFailed} ${texts.apiErrors.server}`,
    )
    expect(address()).toBe('/account')
    expect(signOutButton()).toBeEnabled()

    replies[LOGOUT] = status(204)
    await userEvent.click(signOutButton())
    expect(await screen.findByRole('status')).toHaveTextContent(texts.login.signedOut)
  })

  it('disables the sign-out button while it is pending', async () => {
    const logout = deferred()
    stubApi({ [ME]: account, [LOGOUT]: logout.reply })
    renderApp('/')
    await heading(texts.home.heading)

    await userEvent.click(signOutButton())

    expect(signOutButton()).toBeDisabled()
    await act(async () => logout.resolve(new Response(null, { status: 204 })))
  })

  it('ignores an account answer that arrives after sign-out', async () => {
    const logout = deferred()
    const late = deferred()
    const { replies } = stubApi({ [ME]: account, [LOGOUT]: logout.reply })
    const { address } = renderApp('/account')
    await heading(texts.account.title)

    await userEvent.click(signOutButton())
    replies[ME] = late.reply
    await restoreFromCache()
    await act(async () => logout.resolve(new Response(null, { status: 204 })))
    await act(async () => late.resolve(Response.json(ACCOUNT)))
    await settle()

    expect(address()).toBe('/login')
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()
  })

  it('reloads the account when the page comes back from the browser cache', async () => {
    const { replies } = stubApi({ [ME]: account })
    const { address } = renderApp('/account')
    await heading(texts.account.title)

    const next = deferred()
    replies[ME] = next.reply
    replies[REFRESH] = status(401)
    await restoreFromCache()

    expect(screen.getByRole('status')).toHaveTextContent(texts.common.loading)
    expect(screen.queryByText(ACCOUNT.email)).not.toBeInTheDocument()

    await act(async () => next.resolve(new Response(null, { status: 401 })))
    await screen.findByRole('link', { name: texts.login.signIn })
    expect(address()).toBe('/login?redirect=%2Faccount')
  })

  it('does not reload on an ordinary page show', async () => {
    const { calls } = stubApi({ [ME]: account })
    renderApp('/')
    await heading(texts.home.heading)
    calls.length = 0

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    })

    expect(calls).toEqual([])
  })

  it('tells that a draft portfolio is visible to nobody, with its future address', async () => {
    stubApi({ [ME]: account })
    renderApp('/')

    await heading(texts.home.heading)

    expect(screen.getByRole('main')).toHaveTextContent(`${texts.home.draft} ${PORTFOLIO.url}`)
  })

  it('says nothing about a draft once the portfolio is published', async () => {
    stubApi({
      [ME]: account,
      'GET /api/portfolio': () => Response.json({ ...PORTFOLIO, status: 'published' }),
    })
    renderApp('/')

    await heading(texts.home.heading)

    expect(screen.getByRole('main')).not.toHaveTextContent(texts.home.draft)
  })

  it('can be used with the keyboard', async () => {
    stubApi({ [ME]: account })
    const user = userEvent.setup()
    renderApp('/')
    await heading(texts.home.heading)
    expect(screen.getByRole('main')).not.toHaveFocus()

    await user.tab()
    expect(screen.getByRole('link', { name: texts.layout.skipToContent })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()

    const link = (name: string) => () => screen.getByRole('link', { name })
    const button = (name: string) => () => screen.getByRole('button', { name })
    const tabBackThrough = async (...elements: (() => HTMLElement)[]) => {
      for (const element of elements) {
        await user.tab({ shift: true })
        expect(element()).toHaveFocus()
      }
    }
    const legal = (page: 'legal' | 'privacy' | 'terms') =>
      link(texts.legal.newTab(texts.legal.pages[page]))
    const accountLink = link(texts.layout.account)

    await tabBackThrough(
      legal('terms'),
      legal('privacy'),
      legal('legal'),
      signOutButton,
      accountLink,
    )
    await user.keyboard('{Enter}')

    await heading(texts.account.title)
    expect(screen.getByRole('main')).toHaveFocus()
    expect(accountLink()).toHaveAttribute('aria-current', 'page')

    await tabBackThrough(
      legal('terms'),
      legal('privacy'),
      legal('legal'),
      signOutButton,
      accountLink,
      button(texts.feedback.open),
      link(texts.layout.appearance),
      link(texts.layout.projects),
      link(texts.layout.skills),
      link(texts.layout.path),
      link(texts.layout.profile),
      link(texts.layout.home),
      button(texts.layout.menu),
      link(texts.layout.skipToContent),
    )
  })
})
