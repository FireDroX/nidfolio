import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, deferred, offline, PORTFOLIO, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const VIEWS = 'GET /api/portfolio/views'
const labels = texts.home.views

const views =
  (total: number): Reply =>
  () =>
    Response.json({ days: 30, total })

const portfolioWith =
  (status: string): Reply =>
  () =>
    Response.json({ ...PORTFOLIO, status })

async function section() {
  return within(await screen.findByRole('region', { name: labels.heading }))
}

async function open(portfolioStatus: string, total: number) {
  stubApi({
    [ME]: account,
    [PORTFOLIO_CALL]: portfolioWith(portfolioStatus),
    [VIEWS]: views(total),
  })
  renderApp('/')
  const found = await section()
  await vi.waitFor(() => expect(found.queryByRole('status')).not.toBeInTheDocument())
  return found
}

const content = () => screen.getByRole('region', { name: labels.heading }).textContent

describe('HomePage views', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a loading status', async () => {
    stubApi({ [ME]: account, [VIEWS]: deferred().reply })
    renderApp('/')

    const found = await section()

    expect(found.getByRole('status')).toHaveTextContent(labels.loading)
  })

  it.each([
    [1, '1 vue sur les 30 derniers jours'],
    [2, '2 vues sur les 30 derniers jours'],
    [12_345, `${new Intl.NumberFormat('fr-FR').format(12_345)} vues sur les 30 derniers jours`],
  ])('shows a total of %i', async (total, expected) => {
    const found = await open('published', total)

    expect(content()).toBe(`${labels.heading}${expected}${labels.note}`)
    expect(found.queryByRole('link')).not.toBeInTheDocument()
  })

  it('invites to share the address of a published portfolio without views', async () => {
    const found = await open('published', 0)

    expect(found.getByRole('link', { name: PORTFOLIO.url })).toHaveAttribute('href', PORTFOLIO.url)
    expect(content()).toBe(`${labels.heading}${labels.none(30)} ${PORTFOLIO.url}`)
  })

  it.each(['draft', 'suspended'] as const)(
    'explains why a %s portfolio has no view',
    async (portfolioStatus) => {
      const found = await open(portfolioStatus, 0)

      expect(content()).toBe(`${labels.heading}${labels[portfolioStatus]}`)
      expect(found.queryByRole('link')).not.toBeInTheDocument()
    },
  )

  it.each(['draft', 'suspended'] as const)(
    'keeps the total of a %s portfolio',
    async (portfolioStatus) => {
      await open(portfolioStatus, 3)

      expect(content()).toBe(
        `${labels.heading}3 vues sur les 30 derniers jours${labels[portfolioStatus]}${labels.note}`,
      )
    },
  )

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s without blocking the page, then retries', async (_, reply, message) => {
    const { replies } = stubApi({ [ME]: account, [VIEWS]: reply })
    const { address } = renderApp('/')
    const found = await section()

    expect(await found.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('heading', { name: texts.home.heading })).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()

    replies[VIEWS] = views(4)
    await userEvent.click(found.getByRole('button', { name: texts.common.retry }))

    await vi.waitFor(() => expect(content()).toContain('4 vues'))
    expect(found.queryByRole('alert')).not.toBeInTheDocument()
    expect(found.getByRole('heading', { name: labels.heading })).toHaveFocus()
    await userEvent.click(screen.getByRole('link', { name: texts.layout.account }))
    expect(address()).toBe('/account')
  })
})
