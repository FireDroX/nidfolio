import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiUsage, Milestones, Report } from '#api/admin'
import {
  account,
  ACCOUNT,
  deferred,
  offline,
  status,
  stubApi,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const TEMPLATES = 'GET /api/templates'
const LIST = 'GET /api/admin/reports?status=open&page=1'
const PAGE_2 = 'GET /api/admin/reports?status=open&page=2'
const DISMISSED = 'GET /api/admin/reports?status=dismissed&page=1'
const ALL = 'GET /api/admin/reports?page=1'
const RESOLVE = 'POST /api/admin/reports/1/resolve'
const SUSPEND = 'PUT /api/admin/portfolios/7/suspension'
const LIFT = 'DELETE /api/admin/portfolios/7/suspension'
const MILESTONES = 'GET /api/admin/milestones'
const AI_USAGE = 'GET /api/admin/ai-usage'
const FEEDBACK = 'GET /api/admin/feedback?status=open&page=1'
const REFRESH = 'POST /api/auth/refresh'

const labels = texts.admin
const admin: Reply = () => Response.json({ ...ACCOUNT, role: 'admin' })
const templates: Reply = () => Response.json([])

const HEADING = `${labels.reasons.phishing} · @grace`

function report(overrides: Partial<Report> = {}): Report {
  return {
    id: 1,
    reason: 'phishing',
    message: 'Faux formulaire de connexion',
    status: 'open',
    createdAt: '2026-12-20T09:30:00.000Z',
    resolvedAt: null,
    portfolio: { id: 7, username: 'grace', status: 'published', deleted: false },
    project: { id: 3, slug: 'game', title: 'Orbite', deleted: false },
    targetReports: 3,
    ...overrides,
  }
}

const portfolioIn = (state: 'draft' | 'published' | 'suspended'): Report['portfolio'] => ({
  id: 7,
  username: 'grace',
  status: state,
  deleted: false,
})

const listOf =
  (items: Report[], extra: { total?: number; page?: number } = {}): Reply =>
  () =>
    Response.json({ items, total: items.length, page: 1, pageSize: 20, ...extra })

const resolved =
  (overrides: Partial<Report> = {}): Reply =>
  () =>
    Response.json(
      report({ status: 'actioned', resolvedAt: '2026-12-21T10:00:00.000Z', ...overrides }),
    )

const suspension =
  (state: 'draft' | 'published' | 'suspended'): Reply =>
  () =>
    Response.json({ id: 7, username: 'grace', status: state, suspensionReason: null })

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const showTab = () =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
  })
const count = (calls: string[], call: string) => calls.filter((entry) => entry === call).length
const adminCalls = (calls: string[]) => calls.filter((call) => call.includes('/api/admin/'))

function expireAccess(replies: Record<string, Reply>, renewed: Record<string, Reply>) {
  replies[ME] = status(401)
  for (const call of Object.keys(renewed)) {
    replies[call] = status(404)
  }
  replies[REFRESH] = () => {
    Object.assign(replies, { [ME]: admin }, renewed)
    return new Response(null, { status: 204 })
  }
}

const navigation = () => screen.getByRole('navigation', { name: texts.layout.navigation })
const adminLink = () => within(navigation()).queryByRole('link', { name: labels.title })
const item = (name: string = HEADING) => screen.getByRole('listitem', { name })
const inItem = (name?: string) => within(item(name))
const button = (name: string, heading?: string) => inItem(heading).getByRole('button', { name })
const noButton = (name: string, heading?: string) =>
  expect(inItem(heading).queryByRole('button', { name })).not.toBeInTheDocument()
const filter = () => screen.getByRole('combobox', { name: labels.filter })
const dialog = () => screen.getByRole('alertdialog')
const inDialog = () => within(dialog())
const reasonField = () => inDialog().getByRole('textbox', { name: labels.suspend.reason })

async function open(replies: Record<string, Reply> = {}, path = '/admin') {
  const api = stubApi({ [ME]: admin, [LIST]: listOf([report()]), ...replies })
  const app = renderApp(path)
  await screen.findByRole('heading', { name: labels.title })
  await waitFor(() => expect(screen.queryByText(labels.loading)).not.toBeInTheDocument())
  return { ...api, ...app }
}

async function expand(heading?: string) {
  await userEvent.click(button(labels.show, heading))
}

async function openDetail(replies: Record<string, Reply> = {}, path?: string) {
  const page = await open(replies, path)
  await expand()
  return page
}

async function openSuspension(replies: Record<string, Reply> = {}) {
  const page = await openDetail(replies)
  await userEvent.click(button(labels.suspend.open))
  return page
}

async function suspendWith(reason: string) {
  await userEvent.click(reasonField())
  await userEvent.paste(reason)
  await userEvent.click(inDialog().getByRole('button', { name: labels.suspend.confirm }))
}

async function expectNotice(message: string) {
  const notice = await screen.findByText(message)
  expect(notice).toHaveAttribute('role', 'status')
  await waitFor(() => expect(notice).toHaveFocus())
}

describe('AdminPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('access', () => {
    it('is absent from the menu and not found for a normal account', async () => {
      const { calls } = stubApi({ [ME]: account })
      renderApp('/admin')

      await screen.findByRole('heading', { name: texts.notFound.title })
      await settle()

      expect(adminLink()).not.toBeInTheDocument()
      expect(adminCalls(calls)).toEqual([])
    })

    it('leads a normal account without a portfolio to the onboarding', async () => {
      const { calls } = stubApi({
        [ME]: account,
        [PORTFOLIO_CALL]: status(404),
        [TEMPLATES]: templates,
      })
      const { address } = renderApp('/admin')

      await screen.findByRole('heading', { name: texts.onboarding.username.heading })

      expect(address()).toBe('/onboarding')
      expect(adminLink()).not.toBeInTheDocument()
      expect(adminCalls(calls)).toEqual([])
    })

    it('is reached from the menu by an administrator', async () => {
      stubApi({ [ME]: admin, [LIST]: listOf([report()]) })
      const { address } = renderApp('/account')
      await screen.findByRole('heading', { name: texts.account.title })

      await userEvent.click(adminLink()!)

      await screen.findByRole('listitem', { name: HEADING })
      expect(address()).toBe('/admin')
      expect(document.title).toBe(texts.pageTitle(labels.title, 'Atelier'))
    })

    it('stays open to an administrator without a portfolio', async () => {
      const { address } = await open({ [PORTFOLIO_CALL]: status(404) })

      expect(item()).toBeInTheDocument()
      expect(address()).toBe('/admin')
      expect(
        within(navigation())
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual([texts.layout.onboarding, labels.title, texts.layout.account])
    })

    it('goes back to the dashboard when the role is withdrawn before the list answers', async () => {
      const { replies } = stubApi({ [ME]: admin })
      replies[LIST] = () => {
        replies[ME] = account
        return new Response(null, { status: 404 })
      }
      const { address } = renderApp('/admin')

      await screen.findByRole('heading', { name: texts.home.heading })

      expect(address()).toBe('/')
      expect(adminLink()).not.toBeInTheDocument()
    })

    it('goes back to the dashboard once the role is withdrawn', async () => {
      const { replies, address } = await open()

      replies[ME] = account
      await showTab()

      await screen.findByRole('heading', { name: texts.home.heading })
      expect(address()).toBe('/')
      expect(adminLink()).not.toBeInTheDocument()
    })
  })

  describe('milestones', () => {
    const milestoneLabels = labels.milestones

    const totals =
      (overrides: Partial<Milestones> = {}): Reply =>
      () =>
        Response.json({
          accounts: 1234,
          published: 12,
          publishedUndated: 2,
          medianSecondsToPublish: 5400,
          linkCopied: 1,
          medianSecondsToLinkCopy: 30,
          ...overrides,
        })

    const section = () => within(screen.getByRole('region', { name: milestoneLabels.heading }))
    const step = (name: string) => section().getByText(name).parentElement

    it('counts the accounts of each step with the median delays', async () => {
      await open({ [MILESTONES]: totals() })

      await section().findByText(milestoneLabels.accounts)
      expect(step(milestoneLabels.accounts)).toHaveTextContent('1 234 comptes')
      expect(step(milestoneLabels.published)).toHaveTextContent('12 comptes')
      expect(step(milestoneLabels.published)).toHaveTextContent(milestoneLabels.delay('2 heures'))
      expect(step(milestoneLabels.published)).toHaveTextContent(milestoneLabels.undated(2))
      expect(step(milestoneLabels.linkCopied)).toHaveTextContent('1 compte')
      expect(step(milestoneLabels.linkCopied)).toHaveTextContent(
        milestoneLabels.delay('moins d’une minute'),
      )
      expect(section().getByText(milestoneLabels.note)).toBeInTheDocument()
    })

    it('says when there is no delay to compute, without any undated line', async () => {
      await open({
        [MILESTONES]: totals({
          published: 0,
          publishedUndated: 0,
          medianSecondsToPublish: null,
          linkCopied: 0,
          medianSecondsToLinkCopy: null,
        }),
      })

      await section().findByText(milestoneLabels.accounts)
      expect(section().getAllByText(milestoneLabels.noDelay)).toHaveLength(2)
      expect(section().queryByText(/date enregistrée/)).not.toBeInTheDocument()
    })

    it('shows an empty state without any account', async () => {
      await open({
        [MILESTONES]: totals({
          accounts: 0,
          published: 0,
          publishedUndated: 0,
          medianSecondsToPublish: null,
          linkCopied: 0,
          medianSecondsToLinkCopy: null,
        }),
      })

      expect(await section().findByText(milestoneLabels.empty)).toBeInTheDocument()
      expect(section().queryByText(milestoneLabels.accounts)).not.toBeInTheDocument()
    })

    it('offers to retry after a failure, leaving the queue usable', async () => {
      const { replies } = await open({ [MILESTONES]: status(500) })
      expect(await section().findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
      expect(item()).toBeInTheDocument()

      replies[MILESTONES] = totals()
      await userEvent.click(section().getByRole('button', { name: texts.common.retry }))

      expect(await section().findByText(milestoneLabels.accounts)).toBeInTheDocument()
      expect(section().queryByRole('alert')).not.toBeInTheDocument()
      expect(section().getByRole('heading', { name: milestoneLabels.heading })).toHaveFocus()
    })

    it('leaves the page when the role is withdrawn before the totals answer', async () => {
      const { replies } = stubApi({ [ME]: admin, [LIST]: deferred().reply })
      replies[MILESTONES] = () => {
        replies[ME] = account
        return new Response(null, { status: 404 })
      }
      const { address } = renderApp('/admin')

      await screen.findByRole('heading', { name: texts.home.heading })

      expect(address()).toBe('/')
    })
  })

  describe('AI usage', () => {
    const usageLabels = labels.aiUsage

    const figures =
      (overrides: Partial<AiUsage> = {}): Reply =>
      () =>
        Response.json({
          usage: {
            imports: 3,
            maxImports: 100,
            neurons: 1234,
            maxNeurons: 10000,
            ...overrides,
          },
        })

    const region = () => screen.queryByRole('region', { name: usageLabels.heading })
    const section = () => within(region()!)
    const heading = () => screen.queryByRole('heading', { name: usageLabels.heading })

    it('shows the imports and neurons of the day with their limits', async () => {
      await open({ [AI_USAGE]: figures() })

      expect(await screen.findByText('Imports aujourd’hui : 3 / 100')).toBeInTheDocument()
      expect(section().getByText('1 234 / 10 000 neurones')).toBeInTheDocument()
      expect(
        section().getByText(
          'Ces chiffres ne comptent que les appels de ce serveur, échecs compris. Les neurones d’un appel en échec peuvent être estimés. Remise à zéro à 00:00 UTC.',
        ),
      ).toBeInTheDocument()
    })

    it('is absent when CV import is not configured', async () => {
      const { calls } = await open()
      await settle()

      expect(calls).toContain(AI_USAGE)
      expect(heading()).not.toBeInTheDocument()
      expect(screen.queryByText(usageLabels.loading)).not.toBeInTheDocument()
    })

    it('shows nothing before the first answer', async () => {
      const pending = deferred()
      await open({ [AI_USAGE]: pending.reply })

      expect(heading()).not.toBeInTheDocument()
      expect(screen.queryByText(usageLabels.loading)).not.toBeInTheDocument()

      await act(async () => pending.resolve(await figures()()))
      expect(await screen.findByText(usageLabels.heading)).toBeInTheDocument()
    })

    it('offers to retry after a failure, keeping the focus on its heading', async () => {
      const { replies } = await open({ [AI_USAGE]: status(500) })
      await screen.findByRole('region', { name: usageLabels.heading })
      expect(section().getByRole('alert')).toHaveTextContent(texts.apiErrors.server)
      expect(item()).toBeInTheDocument()

      const pending = deferred()
      replies[AI_USAGE] = pending.reply
      await userEvent.click(section().getByRole('button', { name: texts.common.retry }))

      expect(section().getByRole('status')).toHaveTextContent(usageLabels.loading)
      expect(heading()).toHaveFocus()

      await act(async () => pending.resolve(await figures()()))

      expect(await screen.findByText('Imports aujourd’hui : 3 / 100')).toBeInTheDocument()
      expect(section().queryByRole('alert')).not.toBeInTheDocument()
      expect(heading()).toHaveFocus()
    })

    describe('when a retry says that CV import is not configured', () => {
      const milestones = () =>
        screen.getByRole('heading', { name: labels.milestones.heading })

      async function retry() {
        const { replies } = await open({ [AI_USAGE]: status(500) })
        await screen.findByRole('region', { name: usageLabels.heading })
        const pending = deferred()
        replies[AI_USAGE] = pending.reply
        await userEvent.click(section().getByRole('button', { name: texts.common.retry }))
        expect(heading()).toHaveFocus()
        return () => act(async () => pending.resolve(Response.json({ usage: null })))
      }

      it('disappears and moves the focus to the heading before it', async () => {
        const answer = await retry()

        await answer()

        expect(heading()).not.toBeInTheDocument()
        expect(milestones()).toHaveFocus()
      })

      it('leaves the focus where the administrator has moved it', async () => {
        const answer = await retry()
        filter().focus()

        await answer()

        expect(heading()).not.toBeInTheDocument()
        expect(filter()).toHaveFocus()
      })
    })

    it('leaves the page when the role is withdrawn before the figures answer', async () => {
      const { replies } = stubApi({ [ME]: admin, [LIST]: deferred().reply })
      replies[MILESTONES] = deferred().reply
      replies[AI_USAGE] = () => {
        replies[ME] = account
        return new Response(null, { status: 404 })
      }
      const { address } = renderApp('/admin')

      await screen.findByRole('heading', { name: texts.home.heading })

      expect(address()).toBe('/')
    })
  })

  describe('queue', () => {
    it('shows the open reports by default, whatever the address says', async () => {
      const { calls } = await open({}, '/admin?status=closed&page=zero')

      expect(filter()).toHaveValue('open')
      expect(screen.getByText(labels.total(1))).toBeInTheDocument()
      expect(
        adminCalls(calls).filter(
          (call) => ![LIST, FEEDBACK, MILESTONES, AI_USAGE].includes(call),
        ),
      ).toEqual([])
      expect(screen.queryByRole('navigation', { name: labels.pagination })).not.toBeInTheDocument()
    })

    it('filters by status through the address and goes back to the first page', async () => {
      const { calls, address } = await open(
        {
          [PAGE_2]: listOf([report()], { total: 21, page: 2 }),
          [DISMISSED]: listOf([]),
          [ALL]: listOf([]),
        },
        '/admin?page=2',
      )
      expect(
        within(filter())
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(Object.values(labels.filters))

      await userEvent.selectOptions(filter(), 'dismissed')

      await screen.findByText(labels.empty)
      expect(address()).toBe('/admin?status=dismissed')
      expect(calls).toContain(DISMISSED)

      await userEvent.selectOptions(filter(), 'all')

      await waitFor(() => expect(calls).toContain(ALL))
      expect(address()).toBe('/admin?status=all')
    })

    it('says when no report is open', async () => {
      await open({ [LIST]: listOf([]) })

      expect(screen.getByText(labels.emptyOpen)).toBeInTheDocument()
      expect(screen.getByText(labels.total(0))).toBeInTheDocument()
    })

    it('turns the pages', async () => {
      const { address } = await open({
        [LIST]: listOf([report()], { total: 21 }),
        [PAGE_2]: listOf([report({ id: 2, reason: 'malware' })], { total: 21, page: 2 }),
      })
      const previous = () => screen.getByRole('button', { name: labels.previous })
      const next = () => screen.getByRole('button', { name: labels.next })
      expect(screen.getByText(labels.page(1, 2))).toBeInTheDocument()
      expect(previous()).toBeDisabled()

      await userEvent.click(next())

      await screen.findByText(labels.page(2, 2))
      expect(address()).toBe('/admin?page=2')
      expect(next()).toBeDisabled()
      expect(screen.getByRole('heading', { name: labels.title })).toHaveFocus()

      await userEvent.click(previous())

      await screen.findByText(labels.page(1, 2))
      expect(address()).toBe('/admin')
    })

    it.each([
      ['/admin?page=9', PAGE_2.replace('page=2', 'page=9'), 21, '/admin?page=2'],
      ['/admin?page=3', PAGE_2.replace('page=2', 'page=3'), 0, '/admin'],
    ])('moves %s to the last existing page', async (path, call, total, expected) => {
      const { address, router } = await open(
        {
          [call]: listOf([], { total }),
          [LIST]: listOf([], { total }),
          [PAGE_2]: listOf([report()], { total, page: 2 }),
        },
        path,
      )

      await waitFor(() => expect(address()).toBe(expected))
      await waitFor(() => expect(screen.queryByText(labels.loading)).not.toBeInTheDocument())
      expect(router.state.historyAction).toBe('REPLACE')
    })

    it('leaves a page emptied by an action without losing the message', async () => {
      const { replies, address } = await openDetail(
        { [PAGE_2]: listOf([report()], { total: 21, page: 2 }), [RESOLVE]: resolved() },
        '/admin?page=2',
      )
      replies[PAGE_2] = listOf([], { total: 20, page: 2 })
      replies[LIST] = listOf([report({ id: 2 })], { total: 20 })

      await userEvent.click(button(labels.markActioned))

      await waitFor(() => expect(address()).toBe('/admin'))
      await screen.findByText(labels.total(20))
      await expectNotice(labels.classified.actioned)

      replies[DISMISSED] = listOf([])
      await userEvent.selectOptions(filter(), 'dismissed')

      await screen.findByText(labels.empty)
      expect(screen.queryByText(labels.classified.actioned)).not.toBeInTheDocument()
    })

    it('offers to load again after a failure', async () => {
      const { replies } = await open({ [LIST]: status(500) })
      expect(screen.getByRole('alert')).toHaveTextContent(texts.apiErrors.server)

      replies[LIST] = listOf([report()])
      await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

      expect(await screen.findByRole('listitem', { name: HEADING })).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('shows the reason, the date, the target and the reports on it', async () => {
      await open()

      expect(inItem().getByText('Orbite')).toBeInTheDocument()
      expect(inItem().getByText(labels.targetReports(3))).toBeInTheDocument()
      expect(inItem().getByText(labels.portfolioStatuses.published)).toBeInTheDocument()
      const date = new Intl.DateTimeFormat('fr-FR', {
        dateStyle: 'long',
        timeStyle: 'short',
      }).format(new Date(report().createdAt))
      expect(inItem().getByText((_, element) => element?.tagName === 'TIME')).toHaveAttribute(
        'datetime',
        report().createdAt,
      )
      expect(item()).toHaveTextContent(date.replace(/\s+/g, ' '))
      expect(inItem().queryByText(labels.statuses.open)).not.toBeInTheDocument()
    })

    it('shows how a report was handled', async () => {
      await openDetail({
        [LIST]: listOf([
          report({
            status: 'dismissed',
            resolvedAt: '2026-12-21T10:00:00.000Z',
            targetReports: 1,
          }),
        ]),
      })

      expect(inItem().getByText(labels.statuses.dismissed)).toBeInTheDocument()
      expect(inItem().getByText(labels.targetReports(1))).toBeInTheDocument()
      expect(item()).toHaveTextContent(labels.resolvedOn)
      noButton(labels.dismiss)
      noButton(labels.markActioned)
      expect(button(labels.suspend.open)).toBeInTheDocument()
    })
  })

  describe('hostile content', () => {
    const hostile =
      'https://evil.example <a href="https://evil.example">ici</a> javascript:alert(1) \u202Eexe.txt'

    it('shows what a visitor or an owner wrote as text only', async () => {
      await openDetail({
        [LIST]: listOf([
          report({
            message: hostile,
            reporterEmail: hostile,
            portfolio: portfolioIn('draft'),
            project: { id: 3, slug: 'game', title: hostile, deleted: false },
          }),
        ]),
      })

      const written = inItem().getAllByText((_, element) => element?.textContent === hostile)

      expect(written.map((element) => element.tagName)).toEqual(['BDI', 'P', 'P'])
      expect(written[1]).toHaveAttribute('dir', 'auto')
      expect(written[2]).toHaveAttribute('dir', 'auto')
      expect(written.every((element) => element.childElementCount === 0)).toBe(true)
      expect(inItem().queryByRole('link')).not.toBeInTheDocument()
      expect(item().querySelector('a, img, iframe, script')).toBeNull()
    })

    it('says that a report has no message and shows no e-mail the server does not give', async () => {
      await openDetail({ [LIST]: listOf([report({ message: null })]) })

      expect(inItem().getByText(labels.noMessage)).toBeInTheDocument()
      expect(inItem().queryByText(labels.email)).not.toBeInTheDocument()
    })

    it('says that the reporter left no e-mail', async () => {
      await openDetail({ [LIST]: listOf([report({ reporterEmail: null })]) })

      expect(inItem().getByText(labels.email)).toBeInTheDocument()
      expect(inItem().getByText(labels.noEmail)).toBeInTheDocument()
    })
  })

  describe('reported content', () => {
    it('opens in a new tab without access to the dashboard', async () => {
      await openDetail()

      const links = inItem().getAllByRole('link')

      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        'https://sites.example.test/grace/projects/game',
        'https://sites.example.test/grace',
      ])
      expect(links.map((link) => link.textContent)).toEqual([
        texts.legal.newTab(labels.viewProject),
        texts.legal.newTab(labels.viewPortfolio),
      ])
      for (const link of links) {
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
    })

    it.each(['draft', 'suspended'] as const)('has no link while %s', async (state) => {
      await openDetail({ [LIST]: listOf([report({ portfolio: portfolioIn(state) })]) })

      expect(inItem().getByText(labels.notVisible[state])).toBeInTheDocument()
      expect(inItem().getByText(labels.portfolioStatuses[state])).toBeInTheDocument()
      expect(inItem().queryByRole('link')).not.toBeInTheDocument()
    })

    it('gives no link and no suspension for a deleted portfolio, which can be classified', async () => {
      await openDetail({
        [LIST]: listOf([
          report({
            portfolio: { id: null, username: 'grace', status: null, deleted: true },
            project: { id: null, slug: 'game', title: 'Orbite', deleted: true },
            targetReports: null,
          }),
        ]),
        [RESOLVE]: resolved(),
      })

      expect(inItem().getByText(labels.portfolioDeleted)).toBeInTheDocument()
      expect(inItem().getByText(labels.projectDeleted)).toBeInTheDocument()
      expect(inItem().getByText(labels.deletedTarget)).toBeInTheDocument()
      expect(inItem().getByText(labels.unknownTargetReports)).toBeInTheDocument()
      expect(inItem().queryByRole('link')).not.toBeInTheDocument()
      noButton(labels.suspend.open)
      noButton(labels.lift.open)

      await userEvent.click(button(labels.markActioned))

      await expectNotice(labels.classified.actioned)
    })

    it('keeps the portfolio of a deleted project', async () => {
      await openDetail({
        [LIST]: listOf([
          report({
            project: { id: null, slug: 'game', title: 'Orbite', deleted: true },
            targetReports: null,
          }),
        ]),
      })

      expect(inItem().getByText(labels.projectDeleted)).toBeInTheDocument()
      expect(inItem().getAllByRole('link')).toHaveLength(1)
      expect(inItem().getByRole('link')).toHaveAttribute('href', 'https://sites.example.test/grace')
      expect(button(labels.suspend.open)).toBeInTheDocument()
    })
  })

  describe('classification', () => {
    it.each([
      [labels.dismiss, 'dismissed'],
      [labels.markActioned, 'actioned'],
    ] as const)('sends « %s » directly and reloads the list', async (name, outcome) => {
      const { calls, bodies, replies } = await openDetail({
        [RESOLVE]: resolved({ status: outcome }),
      })
      replies[LIST] = listOf([])
      const loads = count(calls, LIST)

      await userEvent.click(button(name))

      await screen.findByText(labels.emptyOpen)
      await expectNotice(labels.classified[outcome])
      expect(bodies).toEqual([{ outcome }])
      expect(count(calls, LIST)).toBe(loads + 1)
    })

    it('says that the report was already handled elsewhere', async () => {
      const { calls, replies } = await openDetail({
        [RESOLVE]: resolved({ status: 'dismissed' }),
      })
      replies[LIST] = listOf([])
      const loads = count(calls, LIST)

      await userEvent.click(button(labels.markActioned))

      await screen.findByText(labels.emptyOpen)
      await expectNotice(labels.handledElsewhere(labels.statuses.dismissed))
      expect(count(calls, LIST)).toBe(loads + 1)
    })

    it('never leaves a handled report looking open when the reload fails', async () => {
      const { replies } = await openDetail({ [RESOLVE]: resolved() })
      replies[LIST] = offline

      await userEvent.click(button(labels.markActioned))
      await settle()

      await expectNotice(labels.classified.actioned)
      expect(inItem().getByText(labels.statuses.actioned)).toBeInTheDocument()
      noButton(labels.markActioned)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('can be sent again after a network error', async () => {
      const { calls, replies } = await openDetail({ [RESOLVE]: offline })

      await userEvent.click(button(labels.markActioned))

      expect(await inItem().findByRole('alert')).toHaveTextContent(
        `${texts.apiErrors.network} ${labels.retrySafe}`,
      )
      replies[RESOLVE] = resolved()
      replies[LIST] = listOf([])
      await userEvent.click(button(labels.markActioned))

      await expectNotice(labels.classified.actioned)
      expect(count(calls, RESOLVE)).toBe(2)
    })

    it('is sent once for several clicks', async () => {
      const pending = deferred()
      const { calls } = await openDetail({ [RESOLVE]: pending.reply })

      await userEvent.dblClick(button(labels.markActioned))
      await userEvent.click(button(labels.dismiss))

      expect(count(calls, RESOLVE)).toBe(1)
      expect(inItem().getByText(labels.sending)).toHaveAttribute('role', 'status')
      expect(button(labels.markActioned)).toHaveAttribute('aria-disabled', 'true')
    })

    it('says that the report is gone once the list has answered', async () => {
      const { calls, replies } = await openDetail({ [RESOLVE]: status(404) })
      replies[LIST] = listOf([])

      await userEvent.click(button(labels.markActioned))

      await expectNotice(labels.reportGone)
      expect(screen.getByText(labels.emptyOpen)).toBeInTheDocument()
      expect(count(calls, RESOLVE)).toBe(2)
    })

    it('says that the list could not be checked after a missing report', async () => {
      const { replies } = await openDetail({ [RESOLVE]: status(404) })
      replies[LIST] = status(500)

      await userEvent.click(button(labels.markActioned))

      await expectNotice(`${labels.reloadFailed} ${texts.apiErrors.server}`)
      expect(item()).toBeInTheDocument()
    })

    it('goes back to the dashboard without sending again once the role is withdrawn', async () => {
      const { calls, replies, address } = await openDetail({ [RESOLVE]: status(404) })
      replies[ME] = account
      replies[LIST] = status(404)

      await userEvent.click(button(labels.markActioned))

      await screen.findByRole('heading', { name: texts.home.heading })
      expect(address()).toBe('/')
      expect(count(calls, RESOLVE)).toBe(1)
    })
  })

  describe('suspension', () => {
    it('asks for a confirmation naming the portfolio and its consequences', async () => {
      const { calls } = await openSuspension()

      expect(dialog()).toHaveAccessibleName(labels.suspend.title('grace'))
      expect(dialog()).toHaveAccessibleDescription(labels.suspend.description('grace'))
      await userEvent.click(inDialog().getByRole('button', { name: labels.cancel }))

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      await waitFor(() => expect(button(labels.suspend.open)).toHaveFocus())
      expect(calls).not.toContain(SUSPEND)
    })

    it.each([
      ['', labels.suspend.required],
      ['  \n ', labels.suspend.required],
      ['a'.repeat(501), texts.form.tooLong(1)],
      [`${' '.repeat(500)}a`, texts.form.tooLong(1)],
    ])('sends nothing for the reason %j', async (reason, message) => {
      const { calls } = await openSuspension()

      if (reason) {
        await userEvent.click(reasonField())
        await userEvent.paste(reason)
      }
      await userEvent.click(inDialog().getByRole('button', { name: labels.suspend.confirm }))

      expect(reasonField()).toHaveFocus()
      expect(reasonField()).toHaveAttribute('aria-invalid', 'true')
      expect(reasonField()).toHaveAccessibleDescription(expect.stringContaining(message))
      expect(calls).not.toContain(SUSPEND)
    })

    it('suspends every report of the portfolio and reminds to classify', async () => {
      const second = report({ id: 2, reason: 'malware', project: null })
      const secondHeading = `${labels.reasons.malware} · @grace`
      const { calls, bodies, replies } = await openSuspension({
        [LIST]: listOf([report(), second]),
        [SUSPEND]: suspension('suspended'),
      })
      replies[LIST] = offline
      const loads = count(calls, LIST)
      const reason = `  ${'é'.repeat(495)}🎮  `

      await suspendWith(reason)

      await expectNotice(`${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(bodies).toEqual([{ reason }])
      expect(count(calls, LIST)).toBe(loads + 1)
      for (const heading of [HEADING, secondHeading]) {
        expect(inItem(heading).getByText(labels.portfolioStatuses.suspended)).toBeInTheDocument()
      }
      expect(button(labels.lift.open)).toBeInTheDocument()
      noButton(labels.suspend.open)
    })

    it('has nothing to remind on a report already classified', async () => {
      await openSuspension({
        [LIST]: listOf([report({ status: 'actioned' })]),
        [SUSPEND]: suspension('suspended'),
      })

      await suspendWith('Hameçonnage')

      await expectNotice(labels.suspend.done('grace'))
    })

    it('refuses the portfolio of the administrator inside the dialog', async () => {
      await openSuspension({ [SUSPEND]: status(403) })

      await suspendWith('Hameçonnage')

      expect(inDialog().getByRole('alert')).toHaveTextContent(labels.suspend.own)
      expect(reasonField()).toHaveValue('Hameçonnage')
    })

    it('keeps the reason after a network error and sends it again', async () => {
      const { calls, bodies, replies } = await openSuspension({ [SUSPEND]: offline })

      await suspendWith('Hameçonnage')

      expect(inDialog().getByRole('alert')).toHaveTextContent(
        `${texts.apiErrors.network} ${labels.retrySafe}`,
      )
      expect(reasonField()).toHaveValue('Hameçonnage')
      replies[SUSPEND] = suspension('suspended')
      await userEvent.click(inDialog().getByRole('button', { name: labels.suspend.confirm }))

      await expectNotice(`${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`)
      expect(count(calls, SUSPEND)).toBe(2)
      expect(bodies).toEqual([{ reason: 'Hameçonnage' }, { reason: 'Hameçonnage' }])
    })

    it('sends once and cannot be cancelled while sending', async () => {
      const pending = deferred()
      const { calls } = await openSuspension({ [SUSPEND]: pending.reply })
      await userEvent.click(reasonField())
      await userEvent.paste('Hameçonnage')

      await userEvent.dblClick(inDialog().getByRole('button', { name: labels.suspend.confirm }))
      await userEvent.click(reasonField())
      await userEvent.keyboard('{Escape}')

      expect(count(calls, SUSPEND)).toBe(1)
      expect(inDialog().getByRole('button', { name: labels.cancel })).toBeDisabled()
      expect(inDialog().getByText(labels.sending)).toHaveAttribute('role', 'status')
    })

    it('says that the portfolio is gone once the list has answered', async () => {
      const { calls, replies } = await openSuspension({ [SUSPEND]: status(404) })
      replies[LIST] = listOf([])

      await suspendWith('Hameçonnage')

      await expectNotice(labels.portfolioGone)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(count(calls, SUSPEND)).toBe(2)
    })

    it('clears the message when another action starts', async () => {
      const pending = deferred()
      await openSuspension({ [SUSPEND]: suspension('suspended'), [RESOLVE]: pending.reply })
      await suspendWith('Hameçonnage')
      const message = `${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`
      await screen.findByText(message)

      await userEvent.click(button(labels.markActioned))

      expect(screen.queryByText(message)).not.toBeInTheDocument()
    })
  })

  describe('lifting', () => {
    async function openLift(replies: Record<string, Reply>) {
      const page = await openDetail({
        [LIST]: listOf([report({ portfolio: portfolioIn('suspended') })]),
        ...replies,
      })
      await userEvent.click(button(labels.lift.open))
      return page
    }

    const confirm = () =>
      userEvent.click(inDialog().getByRole('button', { name: labels.lift.confirm }))

    it('explains the return to draft and lifts', async () => {
      const { calls } = await openLift({ [LIFT]: suspension('draft') })
      expect(dialog()).toHaveAccessibleName(labels.lift.title('grace'))
      expect(dialog()).toHaveAccessibleDescription(labels.lift.description('grace'))
      expect(calls).not.toContain(LIFT)

      await confirm()

      await expectNotice(labels.lift.done('grace'))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('says that the suspension was already lifted', async () => {
      await openLift({ [LIFT]: suspension('published') })

      await confirm()

      await expectNotice(labels.lift.already('grace', labels.portfolioStatuses.published))
    })

    it('can be sent again from the dialog after a network error', async () => {
      const { calls, replies } = await openLift({ [LIFT]: offline })

      await confirm()

      expect(inDialog().getByRole('alert')).toHaveTextContent(labels.retrySafe)
      replies[LIFT] = suspension('draft')
      await confirm()

      await expectNotice(labels.lift.done('grace'))
      expect(count(calls, LIFT)).toBe(2)
    })
  })

  describe('expired access', () => {
    it.each([
      ['the filter', DISMISSED, '/admin?status=dismissed'],
      ['the page', PAGE_2, '/admin?page=2'],
    ])('renews it and loads the list after a change of %s', async (_, call, expected) => {
      const { calls, replies, address } = await open({
        [LIST]: listOf([report()], { total: 21 }),
      })
      expireAccess(replies, {
        [call]: listOf([report({ id: 2, reason: 'malware' })], { total: 21, page: 2 }),
      })

      if (call === PAGE_2) {
        await userEvent.click(screen.getByRole('button', { name: labels.next }))
      } else {
        await userEvent.selectOptions(filter(), 'dismissed')
      }

      await screen.findByRole('listitem', { name: `${labels.reasons.malware} · @grace` })
      expect(address()).toBe(expected)
      expect(count(calls, call)).toBe(2)
      expect(count(calls, REFRESH)).toBe(1)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('renews it and classifies the report', async () => {
      const { calls, bodies, replies, address } = await openDetail()
      expireAccess(replies, { [RESOLVE]: resolved(), [LIST]: listOf([]) })

      await userEvent.click(button(labels.markActioned))

      await screen.findByText(labels.emptyOpen)
      await expectNotice(labels.classified.actioned)
      expect(address()).toBe('/admin')
      expect(count(calls, RESOLVE)).toBe(2)
      expect(bodies).toEqual([{ outcome: 'actioned' }, { outcome: 'actioned' }])
    })

    it('renews it and suspends once with the typed reason', async () => {
      const { calls, bodies, replies } = await openSuspension()
      const suspended = vi.fn(suspension('suspended'))
      expireAccess(replies, {
        [SUSPEND]: suspended,
        [LIST]: listOf([report({ portfolio: portfolioIn('suspended') })]),
      })

      await suspendWith('Hameçonnage')

      await expectNotice(`${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`)
      expect(suspended).toHaveBeenCalledOnce()
      expect(count(calls, SUSPEND)).toBe(2)
      expect(bodies).toEqual([{ reason: 'Hameçonnage' }, { reason: 'Hameçonnage' }])
    })

    it('renews it and lifts the suspension', async () => {
      const { calls, replies } = await openDetail({
        [LIST]: listOf([report({ portfolio: portfolioIn('suspended') })]),
      })
      await userEvent.click(button(labels.lift.open))
      expireAccess(replies, { [LIFT]: suspension('draft'), [LIST]: listOf([report()]) })

      await userEvent.click(inDialog().getByRole('button', { name: labels.lift.confirm }))

      await expectNotice(labels.lift.done('grace'))
      expect(count(calls, LIFT)).toBe(2)
    })

    it('leads to the sign-in and back to the page once the session is over', async () => {
      const { calls, replies, address } = await openSuspension()
      replies[SUSPEND] = status(404)
      replies[ME] = status(401)
      replies[REFRESH] = status(401)

      await suspendWith('Hameçonnage')

      await screen.findByText(texts.login.expired)
      expect(address()).toBe('/login?redirect=%2Fadmin')
      expect(count(calls, SUSPEND)).toBe(1)
    })

    it('keeps the reason when the account cannot be checked', async () => {
      const { calls, replies, address } = await openSuspension({ [SUSPEND]: status(404) })
      replies[ME] = offline

      await suspendWith('Hameçonnage')

      expect(inDialog().getByRole('alert')).toHaveTextContent(
        `${texts.apiErrors.network} ${labels.retrySafe}`,
      )
      expect(reasonField()).toHaveValue('Hameçonnage')
      expect(address()).toBe('/admin')
      expect(count(calls, SUSPEND)).toBe(1)

      replies[ME] = admin
      replies[SUSPEND] = suspension('suspended')
      await userEvent.click(inDialog().getByRole('button', { name: labels.suspend.confirm }))

      await expectNotice(`${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`)
    })

    it.each([
      ['the account cannot be reached', offline, texts.apiErrors.network, 1],
      ['the account check fails', status(500), texts.apiErrors.server, 1],
      ['an administrator still gets a 404', admin, texts.apiErrors.notFound, 2],
    ])('offers to load the list again when %s', async (_, me, message, sent) => {
      const { calls, replies, address } = await open()
      replies[ME] = me
      replies[DISMISSED] = status(404)

      await userEvent.selectOptions(filter(), 'dismissed')

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      await settle()
      expect(count(calls, DISMISSED)).toBe(sent)
      expect(address()).toBe('/admin?status=dismissed')

      replies[ME] = admin
      replies[DISMISSED] = listOf([])
      await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

      expect(await screen.findByText(labels.empty)).toBeInTheDocument()
    })
  })

  it('is used with the keyboard alone', async () => {
    const { calls } = await open({
      [SUSPEND]: suspension('suspended'),
      [LIFT]: suspension('draft'),
    })
    const toggle = button(labels.show)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    toggle.focus()
    await userEvent.keyboard('{Enter}')

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName(labels.hide)
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBeVisible()

    button(labels.suspend.open).focus()
    await userEvent.keyboard('{Enter}')
    expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(button(labels.suspend.open)).toHaveFocus())

    await userEvent.keyboard('{Enter}')
    reasonField().focus()
    await userEvent.keyboard('Hameçonnage')
    await userEvent.tab()
    await userEvent.tab()
    expect(inDialog().getByRole('button', { name: labels.suspend.confirm })).toHaveFocus()
    await userEvent.keyboard('{Enter}{Enter}')

    await expectNotice(`${labels.suspend.done('grace')} ${labels.suspend.stillOpen}`)
    expect(count(calls, SUSPEND)).toBe(1)
  })
})
