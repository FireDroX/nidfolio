import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Portfolio } from '#api/portfolio'
import { PREVIEW_DEBOUNCE_MS } from '#hooks/usePreview'
import { displayAddress } from '#lib/display-address'
import { DEFAULT_HEADLINE } from '#lib/guide-steps'
import { account, deferred, offline, PORTFOLIO, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { json, project } from '../test/projects'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const VIEWS = 'GET /api/portfolio/views'
const PATH_STEPS = 'GET /api/portfolio/path-steps'
const SKILLS = 'GET /api/portfolio/skills'
const PROJECTS = 'GET /api/portfolio/projects'
const PUBLISH = 'PUT /api/portfolio/publication'
const LINK_COPY = 'PUT /api/portfolio/link-copy'
const PREVIEW = 'POST /api/portfolio/preview'

const home = texts.home
const labels = texts.home.views
const publication = texts.appearance.publication

const BASE = PORTFOLIO as Portfolio
const OWN_HEADLINE = { headline: { fr: 'Étudiante à Lyon, je cherche un stage.' } }
const PUBLISHED: Partial<Portfolio> = {
  ...OWN_HEADLINE,
  status: 'published',
  firstPublishedAt: '2026-12-20T10:00:00.000Z',
}

const answer =
  (changes: Partial<Portfolio> = {}): Reply =>
  () =>
    Response.json({ ...BASE, ...changes })

const items = (count: number) => json(Array.from({ length: count }, (_, id) => ({ id })))

const views =
  (total: number): Reply =>
  () =>
    Response.json({ days: 30, total })

const FILLED: Record<string, Reply> = {
  [PATH_STEPS]: items(2),
  [SKILLS]: items(1),
  [PROJECTS]: json([project('a', 'Orbite'), project('b', 'Snake', { published: false })]),
}

function open(changes: Partial<Portfolio> = {}, replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [PORTFOLIO_CALL]: answer(changes), ...replies })
  const user = userEvent.setup()
  return { ...api, ...renderApp('/'), user }
}

const main = () => within(screen.getByRole('main'))
const title = (name: string) => screen.findByRole('heading', { level: 2, name })
const stepList = () => screen.findByRole('list', { name: home.stepsLabel })
const marks = () => screen.getByRole('main').querySelectorAll('[data-variant="mark"]')
const frame = () => screen.findByTitle(texts.preview.frame)
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const count = (calls: string[], call: string) => calls.filter((made) => made === call).length
const publishNow = () => main().queryByRole('button', { name: home.publishNow })

const rows = async () =>
  within(await stepList())
    .getAllByRole('link')
    .map((link) => ({
      text: [...link.querySelectorAll('span:not([aria-hidden])')].map((part) => part.textContent),
      to: link.getAttribute('href'),
      current: link.getAttribute('aria-current'),
    }))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('HomePage guide', () => {
  it('lists the six steps of a new portfolio, each leading to its screen', async () => {
    open()

    const names = home.stepNames

    expect(await rows()).toEqual(
      [
        [names.profile, 'Accroche par défaut à remplacer', home.toDo, '/profile', 'step'],
        [names.path, 'Aucune étape', home.toDo, '/path', null],
        [names.skills, 'Aucune compétence', home.toDo, '/skills', null],
        [names.projects, 'Aucun projet publié', home.toDo, '/projects', null],
        [names.appearance, 'Modèle Minimal', home.done, '/appearance', null],
        [names.publication, 'Après votre accroche', home.toDo, '/appearance', null],
      ].map(([name, detail, state, to, current]) => ({
        text: [name, detail, state],
        to,
        current,
      })),
    )
    expect(document.title).toContain(home.title)
  })

  it('shows the filled steps as done, counting published projects only', async () => {
    open(OWN_HEADLINE, FILLED)

    expect((await rows()).map(({ text, current }) => [text[1], text[2], current])).toEqual([
      ['Nom et accroche remplis', home.done, null],
      ['2 étapes', home.done, null],
      ['1 compétence', home.done, null],
      ['1 projet publié', home.done, null],
      ['Modèle Minimal', home.done, null],
      ['Vous pouvez publier', home.toDo, 'step'],
    ])
  })

  it.each([
    ['a new draft', {}, {}, 'profile', '/profile'],
    ['an own headline and an empty path', OWN_HEADLINE, {}, 'path', '/path'],
    ['no skill', OWN_HEADLINE, { [PATH_STEPS]: items(1) }, 'skills', '/skills'],
    [
      'no published project',
      OWN_HEADLINE,
      { [PATH_STEPS]: items(1), [SKILLS]: items(1) },
      'projects',
      '/projects',
    ],
  ] as const)('puts one action forward with %s', async (_, changes, replies, key, to) => {
    open(changes, replies)

    expect(await title(home.next[key].heading)).toBeInTheDocument()
    expect(main().getByText(home.next[key].why(DEFAULT_HEADLINE))).toBeInTheDocument()
    expect(marks()).toHaveLength(1)
    expect(main().getByRole('link', { name: home.next[key].action })).toBe(marks()[0])
    expect(marks()[0]).toHaveAttribute('href', to)
  })

  it('offers to publish from here once everything is filled', async () => {
    open(OWN_HEADLINE, FILLED)

    expect(await title(home.next.publication.heading)).toBeInTheDocument()
    expect(marks()).toHaveLength(1)
    expect(main().getByRole('button', { name: home.next.publication.action })).toBe(marks()[0])
    expect(publishNow()).not.toBeInTheDocument()
  })

  it('offers to publish without waiting only with an own headline', async () => {
    open()
    await stepList()

    expect(publishNow()).not.toBeInTheDocument()
  })

  it('says that only the name and the headline are mandatory', async () => {
    open(OWN_HEADLINE)
    await stepList()

    expect(publishNow()).toBeInTheDocument()
    expect(main().getByText(home.required)).toBeInTheDocument()
  })

  it('tells the future address of a draft', async () => {
    const { calls } = open({}, { [VIEWS]: views(0) })
    await stepList()
    await settle()
    expect(calls).toContain(VIEWS)

    expect(screen.getByRole('main')).toHaveTextContent(
      `${home.futureAddress} ${PORTFOLIO.url}`,
    )
    expect(screen.queryByRole('region', { name: labels.heading })).not.toBeInTheDocument()
  })

  it('leads to the screen of a step', async () => {
    const { user, address } = open({}, { 'GET /api/portfolio/profile': deferred().reply })

    await user.click(await screen.findByRole('link', { name: home.next.profile.action }))

    expect(address()).toBe('/profile')
  })

  it('publishes, shows the online view and focuses its title', async () => {
    const pending = deferred()
    const { user, calls } = open(OWN_HEADLINE, { [PUBLISH]: pending.reply })
    await stepList()
    await frame()

    await user.click(publishNow()!)
    await user.click(publishNow()!)

    expect(publishNow()).toHaveAttribute('aria-disabled', 'true')
    expect(main().getByText(publication.publishing)).toHaveAttribute('role', 'status')

    vi.useFakeTimers({ shouldAdvanceTime: true })
    await act(async () => pending.resolve(Response.json({ ...BASE, ...PUBLISHED })))

    expect(await title(home.online.heading)).toHaveFocus()
    await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS))
    expect((await rows()).at(-1)!.text).toEqual([
      home.stepNames.publication,
      'En ligne',
      home.done,
    ])
    const note = `${texts.preview.status.published} ${texts.preview.follows.saved}`
    expect(main().getByText(note)).toBeInTheDocument()
    expect(marks()).toHaveLength(1)
    expect(count(calls, PUBLISH)).toBe(1)
    expect(count(calls, PREVIEW)).toBe(1)
  })

  it('lists what the server finds missing', async () => {
    const { user } = open(OWN_HEADLINE, {
      ...FILLED,
      [PUBLISH]: json({ missing: ['displayName'] }, 409),
    })

    await user.click(await screen.findByRole('button', { name: home.next.publication.action }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(publication.missing)
    expect(
      within(alert).getByRole('link', { name: publication.missingFields.displayName }),
    ).toHaveAttribute('href', '/profile')
  })

  it('shows the suspension met while publishing', async () => {
    const { user, replies } = open(OWN_HEADLINE, { [PUBLISH]: status(403) })
    await stepList()

    replies[PORTFOLIO_CALL] = answer({ status: 'suspended' })
    await user.click(publishNow()!)

    expect(await title(home.suspended.heading)).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['a refusal', status(403), texts.apiErrors.forbidden],
    ['a server error', status(500), texts.apiErrors.server],
    ['a network failure', offline, texts.apiErrors.network],
  ])('reports %s met while publishing', async (_, reply, message) => {
    const { user } = open(OWN_HEADLINE, { [PUBLISH]: reply })
    await stepList()

    await user.click(publishNow()!)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(publishNow()).toHaveAttribute('aria-disabled', 'false')
  })

  it('shows a loading status, keeping the title and the preview', async () => {
    open({}, { [SKILLS]: deferred().reply })

    await frame()

    expect(main().getByText(texts.common.loading)).toHaveAttribute('role', 'status')
    expect(screen.getByRole('heading', { level: 1, name: home.heading })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: home.stepsLabel })).not.toBeInTheDocument()
    expect(marks()).toHaveLength(0)
  })

  it.each([PATH_STEPS, SKILLS, PROJECTS])(
    'reports a failure of %s, keeps the preview, then retries',
    async (call) => {
      const { user, replies } = open({}, { [call]: status(500) })

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
      expect(await frame()).toBeInTheDocument()

      replies[call] = items(0)
      await user.click(main().getByRole('button', { name: texts.common.retry }))

      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
      expect(await stepList()).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )

  it('keeps the past total of a portfolio put back to draft', async () => {
    open({ ...OWN_HEADLINE, firstPublishedAt: PUBLISHED.firstPublishedAt }, { [VIEWS]: views(3) })

    await stepList()

    const found = within(await screen.findByRole('region', { name: labels.heading }))
    expect(await found.findByText(labels.draft)).toBeInTheDocument()
    expect(found.getByText('3')).toBeInTheDocument()
  })

  it('keeps the past total when the first publication was not dated', async () => {
    open(OWN_HEADLINE, { [VIEWS]: views(3) })

    await stepList()

    const found = within(await screen.findByRole('region', { name: labels.heading }))
    expect(await found.findByText(labels.draft)).toBeInTheDocument()
    expect(found.getByText('3')).toBeInTheDocument()
  })
})

describe('HomePage online', () => {
  it('keeps the steps that are still to do on a published portfolio', async () => {
    open(PUBLISHED, { [PATH_STEPS]: items(2) })

    expect(
      await screen.findByRole('heading', { level: 2, name: home.remaining }),
    ).toBeInTheDocument()
    expect((await rows()).map(({ text, current }) => [text[0], text[2], current])).toEqual([
      [home.stepNames.profile, home.done, null],
      [home.stepNames.path, home.done, null],
      [home.stepNames.skills, home.toDo, 'step'],
      [home.stepNames.projects, home.toDo, null],
      [home.stepNames.appearance, home.done, null],
      [home.stepNames.publication, home.done, null],
    ])
    expect(marks()).toHaveLength(1)
  })

  it('reports a failure to read the steps of a published portfolio, then retries', async () => {
    const { user, replies } = open(PUBLISHED, { [SKILLS]: status(500) })

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
    expect(screen.getByRole('button', { name: publication.copy })).toBeInTheDocument()

    replies[SKILLS] = items(0)
    await user.click(main().getByRole('button', { name: texts.common.retry }))

    expect(await stepList()).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the address, one action and no step once everything is filled', async () => {
    const { calls } = open(PUBLISHED, FILLED)

    await title(home.online.heading)

    expect(main().getAllByText(displayAddress(PORTFOLIO.url))).toHaveLength(2)
    expect(marks()).toHaveLength(1)
    expect(marks()[0]).toHaveTextContent(publication.copy)
    const link = main().getByRole('link', { name: texts.legal.newTab(home.online.view) })
    expect(link).toHaveAttribute('href', PORTFOLIO.url)
    expect(link).toHaveAttribute('target', '_blank')
    await frame()
    await settle()
    expect(calls).toContain(PATH_STEPS)
    expect(screen.queryByRole('list', { name: home.stepsLabel })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: home.remaining })).not.toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveTextContent(home.futureAddress)
    expect(calls).not.toContain(LINK_COPY)
  })

  it('copies the link and records every click', async () => {
    const { user, calls } = open(PUBLISHED)
    const copy = await screen.findByRole('button', { name: publication.copy })

    await user.click(copy)
    await user.click(copy)

    expect(await screen.findByText(publication.copied)).toBeInTheDocument()
    await expect(navigator.clipboard.readText()).resolves.toBe(PORTFOLIO.url)
    expect(count(calls, LINK_COPY)).toBe(2)
  })

  it.each([
    ['fails', status(500)],
    ['is cut', offline],
    ['never answers', deferred().reply],
  ])('copies the link when recording the copy %s', async (_, reply) => {
    const { user } = open(PUBLISHED, { [LINK_COPY]: reply })

    await user.click(await screen.findByRole('button', { name: publication.copy }))
    await settle()

    expect(screen.getByText(publication.copied)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says when the link cannot be copied, and still records the click', async () => {
    const { user, calls } = open(PUBLISHED)
    const copy = await screen.findByRole('button', { name: publication.copy })
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refused'))

    await user.click(copy)

    expect(await screen.findByText(publication.copyFailed)).toBeInTheDocument()
    expect(count(calls, LINK_COPY)).toBe(1)
  })
})

describe('HomePage suspended', () => {
  it('gives the reason, without preview or main action', async () => {
    const { calls } = open({ status: 'suspended', suspensionReason: 'Contenu signalé.' })

    await title(home.suspended.heading)
    await settle()

    expect(main().getByText(home.suspended.explanation)).toBeInTheDocument()
    expect(main().getByText('Contenu signalé.').parentElement).toHaveTextContent(
      publication.suspensionReason,
    )
    expect(screen.getByRole('region', { name: labels.heading })).toBeInTheDocument()
    expect(marks()).toHaveLength(0)
    expect(screen.queryByTitle(texts.preview.frame)).not.toBeInTheDocument()
    expect(calls).not.toContain(PREVIEW)
  })

  it('is learned from the preview, and focused', async () => {
    const preview = deferred()
    const { replies } = open({}, { [PREVIEW]: preview.reply })
    await stepList()

    replies[PORTFOLIO_CALL] = answer({ status: 'suspended' })
    await act(async () => preview.resolve(new Response(null, { status: 404 })))

    expect(await title(home.suspended.heading)).toHaveFocus()
  })
})

const section = async () => within(await screen.findByRole('region', { name: labels.heading }))
const content = () => screen.getByRole('region', { name: labels.heading }).textContent

async function openViews(portfolioStatus: Portfolio['status'], total: number) {
  open({ ...PUBLISHED, status: portfolioStatus }, { [VIEWS]: views(total) })
  const found = await section()
  await vi.waitFor(() => expect(found.queryByRole('status')).not.toBeInTheDocument())
  return found
}

describe('HomePage views', () => {
  it('shows a loading status', async () => {
    open(PUBLISHED, { [VIEWS]: deferred().reply })

    const found = await section()

    expect(found.getByRole('status')).toHaveTextContent(labels.loading)
  })

  it.each([
    [1, '1 vue sur les 30 derniers jours'],
    [2, '2 vues sur les 30 derniers jours'],
    [12_345, `${new Intl.NumberFormat('fr-FR').format(12_345)} vues sur les 30 derniers jours`],
  ])('shows a total of %i', async (total, expected) => {
    const found = await openViews('published', total)

    expect(content()).toBe(`${labels.heading}${expected}${labels.note}`)
    expect(found.queryByRole('link')).not.toBeInTheDocument()
  })

  it('invites to share the address of a published portfolio without views', async () => {
    const found = await openViews('published', 0)

    expect(content()).toBe(`${labels.heading}${labels.none(30)}`)
    expect(found.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each(['draft', 'suspended'] as const)(
    'explains why a %s portfolio has no view',
    async (portfolioStatus) => {
      await openViews(portfolioStatus, 0)

      expect(content()).toBe(`${labels.heading}${labels[portfolioStatus]}`)
    },
  )

  it.each(['draft', 'suspended'] as const)(
    'keeps the total of a %s portfolio',
    async (portfolioStatus) => {
      await openViews(portfolioStatus, 3)

      expect(content()).toBe(
        `${labels.heading}3 vues sur les 30 derniers jours${labels[portfolioStatus]}${labels.note}`,
      )
    },
  )

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s without blocking the page, then retries', async (_, reply, message) => {
    const { replies, address, user } = open(PUBLISHED, { [VIEWS]: reply })
    const found = await section()

    expect(await found.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('heading', { name: home.heading })).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()

    replies[VIEWS] = views(4)
    await user.click(found.getByRole('button', { name: texts.common.retry }))

    await vi.waitFor(() => expect(content()).toContain('4 vues'))
    expect(found.queryByRole('alert')).not.toBeInTheDocument()
    expect(found.getByRole('heading', { name: labels.heading })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: texts.layout.account }))
    expect(address()).toBe('/account')
  })
})
