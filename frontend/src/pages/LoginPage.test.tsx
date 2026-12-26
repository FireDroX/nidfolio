import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { account, status, stubApi } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const signInLink = () => screen.getByRole('link', { name: texts.login.signIn })

const anonymous = () =>
  stubApi({ 'GET /api/auth/me': status(401), 'POST /api/auth/refresh': status(401) })

const stopNavigation = (event: Event) => event.preventDefault()

describe('LoginPage', () => {
  beforeEach(() => window.addEventListener('click', stopNavigation, true))

  afterEach(() => {
    window.removeEventListener('click', stopNavigation, true)
    sessionStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('offers the GitHub sign-in with the product name from the configuration', async () => {
    anonymous()
    renderApp('/login?redirect=%2Faccount')

    expect(screen.getByRole('heading', { name: 'Atelier' })).toBeInTheDocument()
    expect(signInLink()).toHaveAttribute('href', '/api/auth/github?redirect=%2Faccount')
    expect(document.title).toBe(texts.pageTitle(texts.login.title, 'Atelier'))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('links the legal pages without a session', async () => {
    anonymous()
    renderApp('/login')

    for (const [page, label] of Object.entries(texts.legal.pages)) {
      const link = screen.getByRole('link', { name: texts.legal.newTab(label) })
      expect(link).toHaveAttribute('href', `https://sites.example.test/${page}?lang=fr`)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
    }
    await vi.waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  })

  it('ignores an external address', () => {
    anonymous()
    renderApp('/login?redirect=https%3A%2F%2Fevil.com')

    expect(signInLink()).toHaveAttribute('href', '/api/auth/github?redirect=%2F')
  })

  it.each(Object.entries(texts.login.errors))('explains the %s failure', async (code, message) => {
    anonymous()
    renderApp(`/login?error=${code}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('says registration is open and that a GitHub account is needed', async () => {
    anonymous()
    renderApp('/login')

    expect(screen.getByText(texts.login.openRegistration)).toBeInTheDocument()
    expect(screen.getByText(texts.login.githubRequired, { exact: false })).toBeInTheDocument()
    const link = screen.getByRole('link', {
      name: texts.legal.newTab(texts.login.createGithubAccount),
    })
    expect(link).toHaveAttribute('href', 'https://github.com/signup')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
    await vi.waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('does not call registration open after it was refused as closed', async () => {
    anonymous()
    renderApp('/login?error=registration_closed')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      texts.login.errors.registration_closed,
    )
    expect(screen.queryByText(texts.login.openRegistration)).not.toBeInTheDocument()
    expect(screen.getByText(texts.login.githubRequired, { exact: false })).toBeInTheDocument()
  })

  it('has a message of its own for the nine failures of the server', () => {
    expect(Object.keys(texts.login.errors)).toEqual([
      'invalid_state',
      'access_denied',
      'invalid_code',
      'github_unavailable',
      'email_unverified',
      'email_taken',
      'registration_closed',
      'rate_limited',
      'server_error',
    ])
    expect(new Set(Object.values(texts.login.errors)).size).toBe(9)
  })

  it.each(['nope', 'constructor', '__proto__', ''])(
    'shows a generic message for the unknown code "%s"',
    async (code) => {
      anonymous()
      renderApp(`/login?error=${code}`)

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.login.unknownError)
    },
  )

  it('keeps the requested address across a failed sign-in', async () => {
    anonymous()
    renderApp('/login?redirect=%2Faccount')
    await userEvent.click(signInLink())

    renderApp('/login?error=access_denied')

    const links = screen.getAllByRole('link', { name: texts.login.signIn })
    expect(links[1]).toHaveAttribute('href', '/api/auth/github?redirect=%2Faccount')
  })

  it('uses the stored address only after a failure', () => {
    sessionStorage.setItem('signInRedirect', '/account')
    anonymous()
    renderApp('/login')

    expect(signInLink()).toHaveAttribute('href', '/api/auth/github?redirect=%2F')
  })

  it('checks the stored address', () => {
    sessionStorage.setItem('signInRedirect', '//evil.com')
    anonymous()
    renderApp('/login?error=access_denied')

    expect(signInLink()).toHaveAttribute('href', '/api/auth/github?redirect=%2F')
  })

  it('works without session storage', async () => {
    const refuse = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    anonymous()
    renderApp('/login?error=access_denied')

    await userEvent.click(signInLink())

    expect(setItem).toHaveBeenCalled()
    expect(signInLink()).toHaveAttribute('href', '/api/auth/github?redirect=%2F')
  })

  it('sends a signed-in user to the requested address', async () => {
    stubApi({ 'GET /api/auth/me': account })
    const { address } = renderApp('/login?redirect=%2Faccount%3Ftab%3D1%23top')

    expect(
      await screen.findByRole('heading', { name: texts.account.title }),
    ).toBeInTheDocument()
    expect(address()).toBe('/account?tab=1#top')
  })

  it('reports an outage, keeps the sign-in link and retries', async () => {
    const { replies } = stubApi({ 'GET /api/auth/me': status(500) })
    renderApp('/login')

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
    expect(signInLink()).toBeInTheDocument()

    replies['GET /api/auth/me'] = account
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    expect(await screen.findByRole('heading', { name: texts.home.heading })).toBeInTheDocument()
  })
})
