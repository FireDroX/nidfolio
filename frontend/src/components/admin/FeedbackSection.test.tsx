import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Feedback } from '#api/admin'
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
const REPORTS = 'GET /api/admin/reports?status=open&page=1'
const DISMISSED = 'GET /api/admin/reports?status=dismissed&page=1'
const LIST = 'GET /api/admin/feedback?status=open&page=1'
const PAGE_2 = 'GET /api/admin/feedback?status=open&page=2'
const RESOLVED = 'GET /api/admin/feedback?status=resolved&page=1'
const ALL = 'GET /api/admin/feedback?page=1'
const RESOLVE = 'POST /api/admin/feedback/5/resolve'

const labels = texts.admin.feedback
const admin: Reply = () => Response.json({ ...ACCOUNT, role: 'admin' })
const noReports: Reply = () => Response.json({ items: [], total: 0, page: 1, pageSize: 20 })

function feedback(overrides: Partial<Feedback> = {}): Feedback {
  return {
    id: 5,
    page: '/projects',
    message: 'Je ne trouve pas le bouton',
    browser: null,
    system: null,
    status: 'open',
    createdAt: '2026-12-22T09:30:00.000Z',
    resolvedAt: null,
    author: { username: 'grace', email: 'grace@example.org' },
    ...overrides,
  }
}

const handled = (overrides: Partial<Feedback> = {}) =>
  feedback({ status: 'resolved', resolvedAt: '2026-12-23T10:00:00.000Z', ...overrides })

const listOf =
  (items: Feedback[], extra: { total?: number; page?: number } = {}): Reply =>
  () =>
    Response.json({ items, total: items.length, page: 1, pageSize: 20, ...extra })

const resolved =
  (overrides: Partial<Feedback> = {}): Reply =>
  () =>
    Response.json(handled(overrides))

const region = () => screen.getByRole('region', { name: labels.heading })
const section = () => within(region())
const heading = () => section().getByRole('heading', { name: labels.heading })
const filter = () => section().getByRole('combobox', { name: labels.filter })
const item = (name = '@grace') => section().getByRole('listitem', { name })
const resolveButton = () => within(item()).getByRole('button', { name: labels.resolve })
const count = (calls: string[], call: string) => calls.filter((entry) => entry === call).length
const loaded = () =>
  waitFor(() => expect(screen.queryByText(labels.loading)).not.toBeInTheDocument())

async function open(replies: Record<string, Reply> = {}, path = '/admin') {
  const api = stubApi({
    [ME]: admin,
    [REPORTS]: noReports,
    [LIST]: listOf([feedback()]),
    ...replies,
  })
  const app = renderApp(path)
  await screen.findByRole('region', { name: labels.heading })
  await loaded()
  return { ...api, ...app }
}

async function expectNotice(message: string) {
  const notice = await section().findByText(message)
  expect(notice).toHaveAttribute('role', 'status')
  await waitFor(() => expect(notice).toHaveFocus())
}

const formatted = (date: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
    .format(new Date(date))
    .replace(/\s+/g, ' ')

describe('FeedbackSection', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('calls no administration route for a normal account', async () => {
    const { calls } = stubApi({ [ME]: account })
    renderApp('/admin')

    await screen.findByRole('heading', { name: texts.notFound.title })

    expect(screen.queryByRole('region', { name: labels.heading })).not.toBeInTheDocument()
    expect(calls.filter((call) => call.includes('/api/admin/'))).toEqual([])
  })

  it('lists the messages to handle with their date, page and author', async () => {
    const { address } = await open()

    expect(filter()).toHaveValue('open')
    expect(section().getByText(labels.total(1))).toBeInTheDocument()
    expect(item()).toHaveTextContent('grace@example.org')
    expect(item()).toHaveTextContent(`${labels.concerned} /projects`)
    expect(item()).toHaveTextContent(formatted(feedback().createdAt))
    expect(within(item()).getByText('Je ne trouve pas le bouton')).toBeInTheDocument()
    expect(resolveButton()).toHaveAccessibleDescription('@grace')
    expect(within(item()).queryByRole('link')).not.toBeInTheDocument()
    expect(address()).toBe('/admin')
  })

  it.each([
    ['Firefox 142', 'Linux', 'Firefox 142, Linux'],
    ['Safari', null, 'Safari'],
    [null, 'Windows', 'Windows'],
  ])('shows the browser %s and the system %s', async (browser, system, shown) => {
    await open({ [LIST]: listOf([feedback({ browser, system })]) })

    expect(item()).toHaveTextContent(`${labels.client} ${shown}`)
  })

  it('says nothing of an unknown browser and system', async () => {
    await open()

    expect(item()).not.toHaveTextContent(labels.client)
  })

  it('names an author without a portfolio by the e-mail, written once', async () => {
    await open({
      [LIST]: listOf([feedback({ author: { username: null, email: 'alan@example.org' } })]),
    })

    const entry = item('alan@example.org')

    expect(within(entry).getAllByText('alan@example.org')).toHaveLength(1)
    expect(within(entry).getByRole('heading', { name: 'alan@example.org' })).toBeInTheDocument()
  })

  it('filters the list, showing how a message was handled', async () => {
    const { calls, address } = await open({
      [RESOLVED]: listOf([handled()]),
      [ALL]: listOf([]),
    })
    expect(
      within(filter())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(Object.values(labels.filters))

    await userEvent.selectOptions(filter(), 'resolved')
    await loaded()

    expect(within(item()).getByText(labels.resolved)).toBeInTheDocument()
    expect(item()).toHaveTextContent(
      `${texts.admin.resolvedOn} ${formatted(handled().resolvedAt!)}`,
    )
    expect(within(item()).queryByRole('button')).not.toBeInTheDocument()

    await userEvent.selectOptions(filter(), 'all')
    await loaded()

    expect(section().getByText(labels.empty)).toBeInTheDocument()
    expect(calls).toContain(ALL)
    expect(address()).toBe('/admin')
  })

  it('says when there is nothing to handle', async () => {
    await open({ [LIST]: listOf([]) })

    expect(section().getByText(labels.emptyOpen)).toBeInTheDocument()
    expect(section().getByText(labels.total(0))).toBeInTheDocument()
    expect(section().queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('turns the pages and goes back to the first one with another filter', async () => {
    const { calls, address } = await open({
      [LIST]: listOf([feedback()], { total: 21 }),
      [PAGE_2]: listOf([feedback({ id: 6 })], { total: 21, page: 2 }),
      [RESOLVED]: listOf([]),
    })
    const previous = () => section().getByRole('button', { name: texts.admin.previous })
    const next = () => section().getByRole('button', { name: texts.admin.next })
    expect(section().getByRole('navigation', { name: labels.pagination })).toBeInTheDocument()
    expect(previous()).toBeDisabled()

    await userEvent.click(next())

    await section().findByText(texts.admin.page(2, 2))
    expect(next()).toBeDisabled()
    expect(heading()).toHaveFocus()

    await userEvent.click(previous())
    await section().findByText(texts.admin.page(1, 2))
    await userEvent.click(next())
    await section().findByText(texts.admin.page(2, 2))
    await userEvent.selectOptions(filter(), 'resolved')
    await loaded()

    expect(calls).toContain(RESOLVED)
    expect(address()).toBe('/admin')
  })

  it('leaves a page emptied by an action without losing the message', async () => {
    const { calls, replies } = await open({
      [LIST]: listOf([feedback({ id: 6 })], { total: 21 }),
      [PAGE_2]: listOf([feedback()], { total: 21, page: 2 }),
      [RESOLVE]: resolved(),
    })
    await userEvent.click(section().getByRole('button', { name: texts.admin.next }))
    await section().findByText(texts.admin.page(2, 2))
    replies[PAGE_2] = listOf([], { total: 20, page: 2 })
    replies[LIST] = listOf([feedback({ id: 6 })], { total: 20 })
    const loads = count(calls, LIST)

    await userEvent.click(resolveButton())

    await section().findByText(labels.total(20))
    await expectNotice(labels.done)
    expect(count(calls, LIST)).toBe(loads + 1)
  })

  it('offers to load again after a failure, leaving the reports usable', async () => {
    const { replies } = await open({ [LIST]: status(500), [DISMISSED]: noReports })
    expect(section().getByRole('alert')).toHaveTextContent(texts.apiErrors.server)

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: texts.admin.filter }),
      'dismissed',
    )
    expect(await screen.findByText(texts.admin.empty)).toBeInTheDocument()

    replies[LIST] = listOf([feedback()])
    await userEvent.click(section().getByRole('button', { name: texts.common.retry }))

    expect(await section().findByRole('listitem', { name: '@grace' })).toBeInTheDocument()
    expect(section().queryByRole('alert')).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('stays usable when the reports cannot be loaded', async () => {
    await open({ [REPORTS]: status(500), [RESOLVE]: resolved() })
    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)

    await userEvent.click(resolveButton())

    await expectNotice(labels.done)
  })

  it('shows what was written as text only', async () => {
    const hostile =
      'https://evil.example <a href="https://evil.example">ici</a> javascript:alert(1) \u202Eexe.txt'
    await open({
      [LIST]: listOf([
        feedback({
          message: hostile,
          page: hostile,
          author: { username: hostile, email: hostile },
        }),
      ]),
    })

    const entry = section().getByRole('listitem')

    expect([...entry.querySelectorAll('bdi')].map((element) => element.textContent)).toEqual([
      `@${hostile}`,
      hostile,
      hostile,
    ])
    const written = entry.querySelector('p[dir="auto"]')
    expect(written?.textContent).toBe(hostile)
    expect(written?.childElementCount).toBe(0)
    expect(entry.querySelector('a, img, iframe, script')).toBeNull()
  })

  it.each([
    ['now', '2026-12-23T10:00:00.000Z'],
    ['already elsewhere', '2026-12-22T12:00:00.000Z'],
  ])('updates the list for a message handled %s', async (_, resolvedAt) => {
    const { calls, bodies, replies } = await open({ [RESOLVE]: resolved({ resolvedAt }) })
    replies[LIST] = listOf([])
    const loads = count(calls, LIST)

    await userEvent.click(resolveButton())

    await section().findByText(labels.emptyOpen)
    await expectNotice(labels.done)
    expect(bodies).toEqual([])
    expect(count(calls, LIST)).toBe(loads + 1)
  })

  it('never leaves a handled message looking open when the reload fails', async () => {
    const { replies } = await open({ [RESOLVE]: resolved() })
    replies[LIST] = offline

    await userEvent.click(resolveButton())

    await expectNotice(labels.done)
    expect(within(item()).getByText(labels.resolved)).toBeInTheDocument()
    expect(within(item()).queryByRole('button')).not.toBeInTheDocument()
    expect(section().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that a message is gone once the list has answered', async () => {
    const { replies } = await open({ [RESOLVE]: status(404) })
    replies[LIST] = listOf([])

    await userEvent.click(resolveButton())

    await expectNotice(labels.gone)
    expect(section().getByText(labels.emptyOpen)).toBeInTheDocument()
  })

  it('says that the list could not be checked after a missing message', async () => {
    const { replies } = await open({ [RESOLVE]: status(404) })
    replies[LIST] = status(500)

    await userEvent.click(resolveButton())

    await expectNotice(`${texts.admin.reloadFailed} ${texts.apiErrors.server}`)
    expect(item()).toBeInTheDocument()
  })

  it('can be sent again after a network error', async () => {
    const { calls, replies } = await open({ [RESOLVE]: offline })

    await userEvent.click(resolveButton())

    expect(await within(item()).findByRole('alert')).toHaveTextContent(
      `${texts.apiErrors.network} ${texts.admin.retrySafe}`,
    )
    replies[RESOLVE] = resolved()
    replies[LIST] = listOf([])
    await userEvent.click(resolveButton())

    await expectNotice(labels.done)
    expect(count(calls, RESOLVE)).toBe(2)
  })

  it('is sent once for a double click', async () => {
    const pending = deferred()
    const { calls } = await open({ [RESOLVE]: pending.reply })

    await userEvent.dblClick(resolveButton())

    expect(count(calls, RESOLVE)).toBe(1)
    expect(within(item()).getByText(texts.admin.sending)).toHaveAttribute('role', 'status')
    expect(resolveButton()).toHaveAttribute('aria-disabled', 'true')
  })

  it('clears the message when the filter changes', async () => {
    const { replies } = await open({ [RESOLVE]: resolved(), [RESOLVED]: listOf([]) })
    replies[LIST] = listOf([])
    await userEvent.click(resolveButton())
    await expectNotice(labels.done)

    await userEvent.selectOptions(filter(), 'resolved')

    expect(section().queryByText(labels.done)).not.toBeInTheDocument()
  })

  it('leaves the page when the role is withdrawn before an action', async () => {
    const { calls, replies, address } = await open({ [RESOLVE]: status(404) })
    replies[ME] = account
    replies[LIST] = status(404)

    await userEvent.click(resolveButton())

    await screen.findByRole('heading', { name: texts.home.heading })
    expect(address()).toBe('/')
    expect(count(calls, RESOLVE)).toBe(1)
  })

  it('leaves the page when the role is withdrawn before the list answers', async () => {
    const { replies } = stubApi({ [ME]: admin, [REPORTS]: deferred().reply })
    replies['GET /api/admin/milestones'] = deferred().reply
    replies[LIST] = () => {
      replies[ME] = account
      return new Response(null, { status: 404 })
    }
    const { address } = renderApp('/admin')

    await screen.findByRole('heading', { name: texts.home.heading })

    expect(address()).toBe('/')
  })

  it('leaves the address and the reports filter alone', async () => {
    const { address } = await open(
      {
        [DISMISSED]: noReports,
        [LIST]: listOf([feedback()], { total: 21 }),
        [PAGE_2]: listOf([feedback()], { total: 21, page: 2 }),
        [RESOLVED]: listOf([]),
      },
      '/admin?status=dismissed',
    )
    const reportFilter = () => screen.getByRole('combobox', { name: texts.admin.filter })

    await userEvent.click(section().getByRole('button', { name: texts.admin.next }))
    await section().findByText(texts.admin.page(2, 2))
    await userEvent.selectOptions(filter(), 'resolved')
    await loaded()

    expect(address()).toBe('/admin?status=dismissed')
    expect(reportFilter()).toHaveValue('dismissed')
  })
})
