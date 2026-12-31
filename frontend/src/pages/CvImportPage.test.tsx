import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CvProposal } from '#api/cv-imports'
import {
  account,
  deferred,
  offline,
  PORTFOLIO,
  status,
  stubApi,
  writes,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const PROPOSAL_CALL = 'GET /api/cv-imports/proposal'
const PREVIOUS = 'GET /api/cv-imports/previous-version'
const PROFILE = 'GET /api/portfolio/profile'
const STEPS = 'GET /api/portfolio/path-steps'
const SKILLS = 'GET /api/portfolio/skills'
const PROJECTS = 'GET /api/portfolio/projects'
const QUOTA = 'GET /api/portfolio/projects/quota'
const APPLY = 'POST /api/cv-imports/apply'
const RESTORE = 'POST /api/cv-imports/previous-version/restore'
const EXPIRES_AT = '2026-12-31T10:00:00.000Z'
const APPLIED_AT = '2026-12-30T08:00:00.000Z'

const { layout, common, apiErrors, form, leave, githubImport, path: pathLabels } = texts
const { cvImport } = texts
const labels = cvImport.review
const previousLabels = labels.previous

const PROPOSAL: CvProposal = {
  profile: {
    headline: { en: 'Web developer' },
    bio: { fr: 'Nouvelle bio' },
    about: null,
    location: 'Nantes',
  },
  links: [
    { kind: 'github', label: 'Code', url: 'https://github.com/camille' },
    { kind: 'website', label: 'Site', url: 'https://camille.example.com/un/chemin/entier' },
  ],
  path: [
    {
      kind: 'education',
      title: { fr: 'BUT Informatique' },
      place: 'IUT Lyon 1',
      startedOn: '2025-09-01',
      endedOn: null,
      description: { fr: 'Deuxième année' },
      stack: ['React', 'Godot'],
    },
    {
      kind: 'next',
      title: { fr: 'Stage' },
      place: null,
      startedOn: '2027-04-01',
      endedOn: null,
      description: null,
      stack: [],
    },
  ],
  skills: [
    { category: 'Web', name: 'Rust' },
    { category: 'Web', name: 'Go' },
  ],
  projects: [
    {
      name: 'Jeu',
      description: { fr: 'Un jeu' },
      type: 'game',
      stack: ['Unity'],
      demoUrl: 'https://jeu.example.com/',
      repoUrl: 'https://github.com/camille/jeu',
    },
    {
      name: 'Sans adresse',
      description: {},
      type: null,
      stack: [],
      demoUrl: null,
      repoUrl: null,
    },
  ],
  toReview: [],
}

const NAMES = { fr: null, en: null }
const CURRENT_PROFILE = {
  displayName: 'Camille',
  headline: { fr: 'Ancienne accroche', en: null },
  bio: { fr: 'Ancienne bio', en: 'Old bio' },
  about: NAMES,
  location: 'Lyon',
  contactEmail: null,
  defaultLocale: 'fr',
  availability: null,
  links: [{ kind: 'github', label: 'GitHub', url: 'https://github.com/camille' }],
  hasAvatar: false,
}

const CURRENT_STEP = {
  id: 1,
  kind: 'experience',
  title: { fr: 'Vendeuse', en: null },
  place: 'Villeurbanne',
  startedOn: '2025-07-01',
  endedOn: '2025-08-01',
  description: NAMES,
  stack: [],
}

const pending = (changes: Partial<CvProposal> = {}) =>
  json({ proposal: { ...PROPOSAL, ...changes }, expiresAt: EXPIRES_AT })
const nothing = json({ proposal: null, expiresAt: null })
const version = (modified = false) =>
  json({
    previousVersion: { appliedAt: APPLIED_AT, expiresAt: '2027-01-06T08:00:00.000Z', modified },
  })
const published: Reply = () => Response.json({ ...PORTFOLIO, status: 'published' })
const refusal = (code: number, body: object) => json(body, code)

function stub(replies: Record<string, Reply> = {}) {
  return stubApi({
    [ME]: account,
    [PROPOSAL_CALL]: pending(),
    [PROFILE]: json(CURRENT_PROFILE),
    [STEPS]: json([CURRENT_STEP]),
    [SKILLS]: json([{ id: 1, category: 'Langues', name: 'Anglais' }]),
    [PROJECTS]: json([project('p1', 'Ancien')]),
    [QUOTA]: quotaOf(),
    ...replies,
  })
}

async function open(replies: Record<string, Reply> = {}) {
  const api = stub(replies)
  const app = renderApp('/cv-import')
  await screen.findByRole('button', { name: labels.apply })
  return { ...api, ...app, user: userEvent.setup() }
}

const section = (name: string) => within(screen.getByRole('region', { name }))
const profile = () => section(layout.profile)
const links = () => section(texts.profile.links.heading)
const steps = () => section(layout.path)
const skills = () => section(layout.skills)
const projects = () => section(layout.projects)
const keep = (part: ReturnType<typeof section>) =>
  part.getByRole<HTMLInputElement>('radio', { name: labels.keep })
const replace = (part: ReturnType<typeof section>) =>
  part.getByRole<HTMLInputElement>('radio', { name: labels.replace })
const box = (part: ReturnType<typeof section>, name: string | RegExp) =>
  part.getByRole<HTMLInputElement>('checkbox', { name })
const applyButton = () => screen.getByRole('button', { name: labels.apply })
const placeField = () =>
  steps().getByRole<HTMLInputElement>('textbox', { name: labels.placeOf('Stage') })
const addressField = () =>
  projects().getByRole<HTMLInputElement>('textbox', {
    name: labels.demoAddress('Sans adresse'),
  })
const dialog = () => within(screen.getByRole('alertdialog'))
const noDialog = () => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
const outcome = async (message: string) => (await screen.findByText(message)).parentElement!
const chosen = () =>
  within(screen.getByRole('list', { name: labels.choice }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
const flagged = () =>
  screen
    .getAllByText(labels.toReview)
    .map((badge) => badge.parentElement!.textContent!.replace(labels.toReview, '').trim())

describe('CvImportPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('warns that the proposal may be wrong and chooses nothing', async () => {
    const { calls } = await open()

    expect(screen.getByText(labels.warning)).toBeVisible()
    expect(screen.getByText(labels.keptUntil, { exact: false })).toHaveTextContent('2026')
    expect(screen.queryByText(labels.toReview)).not.toBeInTheDocument()
    for (const part of [profile(), steps(), skills()]) {
      expect(keep(part)).toBeChecked()
      expect(replace(part)).not.toBeChecked()
    }
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).not.toBeChecked()
    }
    expect(screen.getByText(labels.nothing)).toBeInTheDocument()
    expect(document.title).toBe(texts.pageTitle(labels.title, 'Atelier'))
    expect(writes(calls)).toEqual([])
  })

  it('marks every value to read again, beside it', async () => {
    await open({
      [PROPOSAL_CALL]: pending({
        profile: { ...PROPOSAL.profile, about: { fr: 'Depuis 2019' } },
        toReview: [
          'profile.headline.en',
          'profile.about.fr',
          'profile.location',
          'links.1.url',
          'path.0.title',
          'path.0.title.fr',
          'path.0.place',
          'path.0.startedOn',
          'path.0.endedOn',
          'path.0.description.fr',
          'path.0.stack.1',
          'skills.1.name',
          'projects.0.name',
          'projects.0.description.fr',
          'projects.0.stack.0',
          'path.1.place',
          'next',
        ],
      }),
    })

    const { languages } = labels
    const line = (language: string, value: string) => `${language}\u00a0: ${value}`
    expect(flagged()).toEqual([
      labels.seeksSomething,
      line(languages.fr, 'Web developer'),
      line(languages.en, 'Web developer'),
      line(languages.fr, 'Depuis 2019'),
      line(texts.profile.identity.location, 'Nantes'),
      'https://camille.example.com/un/chemin/entier',
      line(languages.fr, 'BUT Informatique'),
      line(pathLabels.place, 'IUT Lyon 1'),
      line(pathLabels.startedOn, 'septembre 2025'),
      line(pathLabels.endedOn, labels.dateNotUnderstood),
      line(languages.fr, 'Deuxième année'),
      expect.stringContaining('Godot'),
      labels.noPlace,
      expect.stringContaining('Go'),
      'Jeu',
      line(languages.fr, 'Un jeu'),
      line(pathLabels.stack, 'Unity'),
    ])
    expect(placeField()).toHaveAccessibleDescription(expect.stringContaining(labels.toReview))
    expect(box(projects(), `Jeu ${labels.toReview}`)).toBeInTheDocument()
  })

  it('shows addresses in full as plain text', async () => {
    await open()

    for (const address of [
      'https://camille.example.com/un/chemin/entier',
      'https://jeu.example.com/',
      'https://github.com/camille/jeu',
    ]) {
      expect(screen.getByText(address)).toBeVisible()
      expect(screen.getByText(address).closest('a')).toBeNull()
    }
  })

  it('shows what the server will write in each language', async () => {
    await open()

    expect(profile().getByText('Ancienne accroche')).toBeInTheDocument()
    expect(profile().getByText(labels.copied.fr)).toBeInTheDocument()
    expect(profile().getAllByText('Web developer')).toHaveLength(2)
    expect(profile().getByText(labels.erased.en)).toBeInTheDocument()
    expect(profile().queryByText(labels.erased.fr)).not.toBeInTheDocument()
    expect(profile().getByText(labels.keptValue)).toBeInTheDocument()
    expect(steps().getByText(labels.pathReplaces)).toBeInTheDocument()
    expect(steps().getByText('Villeurbanne')).toBeInTheDocument()
    expect(skills().getByText(labels.skillsReplaces)).toBeInTheDocument()
    expect(projects().getByText('Ancien')).toBeInTheDocument()
  })

  it('offers no choice for what the CV does not fill', async () => {
    await open({
      [PROPOSAL_CALL]: pending({
        profile: { headline: null, bio: null, about: null, location: null },
        links: [],
        path: [],
        skills: [],
        projects: [],
      }),
    })

    expect(screen.getAllByText(labels.proposesNothing)).toHaveLength(3)
    expect(links().getByText(labels.noLinks)).toBeInTheDocument()
    expect(projects().getByText(labels.noProjects)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('sends nothing while nothing is chosen', async () => {
    const { calls, user } = await open()

    await user.click(applyButton())

    expect(screen.getByRole('alert')).toHaveTextContent(labels.chooseFirst)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(writes(calls)).toEqual([])
  })

  it('sends exactly the choices of a draft, then confirms and offers to go back', async () => {
    const { calls, bodies, replies, user, address } = await open({ [APPLY]: json({}) })

    await user.click(replace(profile()))
    await user.click(replace(steps()))
    await user.type(placeField(), '  Nantes ')
    await user.click(replace(steps()))
    await user.click(replace(skills()))
    await user.click(box(links(), 'Site'))
    await user.click(box(projects(), 'Sans adresse'))
    await user.type(addressField(), 'https://outil.example.com/')
    await user.click(box(projects(), 'Jeu'))
    expect(chosen()).toEqual([
      labels.actions.profile,
      labels.actions.path,
      labels.actions.skills,
      labels.actions.links(1),
      labels.actions.projects(2),
    ])

    replies[PROPOSAL_CALL] = nothing
    replies[PREVIOUS] = version()
    await user.click(applyButton())

    const confirmation = await outcome(labels.outcomes.applied)
    expect(confirmation).toHaveFocus()
    expect(bodies).toEqual([
      {
        proposalExpiresAt: EXPIRES_AT,
        replace: ['profile', 'path', 'skills'],
        links: [1],
        projects: [{ index: 0 }, { index: 1, demoUrl: 'https://outil.example.com/' }],
        places: [{ index: 1, place: 'Nantes' }],
      },
    ])
    expect(writes(calls)).toEqual([APPLY])
    expect(await screen.findByRole('button', { name: previousLabels.open })).toBeInTheDocument()
    expect(screen.getByText(labels.applied, { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: labels.apply })).not.toBeInTheDocument()

    await user.click(within(confirmation).getByRole('link', { name: labels.seeHome }))
    await screen.findByRole('heading', { name: texts.home.heading })
    expect(address()).toBe('/')
  })

  it('sends once on a double click, and keeps the outcome when reading again fails', async () => {
    const answer = deferred()
    const { calls, replies, user } = await open({ [APPLY]: answer.reply })
    await user.click(box(links(), 'Site'))

    await user.dblClick(applyButton())
    expect(screen.getByText(labels.applying)).toHaveAttribute('role', 'status')
    expect(writes(calls)).toEqual([APPLY])

    replies[PROPOSAL_CALL] = status(500)
    answer.resolve(Response.json({}))

    expect(await screen.findByRole('alert')).toHaveTextContent(apiErrors.server)
    expect(await outcome(labels.outcomes.applied)).toHaveFocus()
  })

  it('says that a published site changes at once, and sends nothing when cancelled', async () => {
    const answer = deferred()
    const { calls, bodies, replies, user } = await open({
      [PORTFOLIO_CALL]: published,
      [APPLY]: answer.reply,
    })
    await user.click(replace(skills()))

    await user.click(applyButton())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      `${labels.siteChanges} ${PORTFOLIO.url}`,
    )
    expect(dialog().getByText(labels.actions.skills)).toBeInTheDocument()
    await user.click(dialog().getByRole('button', { name: labels.cancel }))

    noDialog()
    expect(writes(calls)).toEqual([])
    expect(replace(skills())).toBeChecked()
    await waitFor(() => expect(applyButton()).toHaveFocus())

    await user.click(applyButton())
    await user.dblClick(dialog().getByRole('button', { name: labels.apply }))
    await user.keyboard('{Escape}')
    await user.click(dialog().getByRole('button', { name: labels.cancel }))
    expect(dialog().getByText(labels.applying)).toHaveAttribute('role', 'status')
    expect(writes(calls)).toEqual([APPLY])

    replies[PROPOSAL_CALL] = nothing
    replies[PREVIOUS] = version()
    answer.resolve(Response.json({}))

    expect(await outcome(labels.outcomes.applied)).toHaveFocus()
    noDialog()
    expect(bodies).toEqual([{ proposalExpiresAt: EXPIRES_AT, replace: ['skills'] }])
  })

  it.each([
    ['empty', '', form.addressErrors.empty],
    ['not secure', 'http://outil.example.com/', form.addressErrors.insecure],
    ['too long', `https://${'a'.repeat(500)}.com/`, form.tooLong(13)],
  ])('keeps a project whose typed address is %s', async (_, typed, message) => {
    const { calls, user } = await open({ [PORTFOLIO_CALL]: published })
    expect(projects().getByText(labels.needsAddress)).toBeInTheDocument()
    expect(projects().getByRole('link', { name: githubImport.title })).toHaveAttribute(
      'href',
      '/projects/import',
    )
    await user.click(box(projects(), 'Sans adresse'))
    if (typed) {
      await user.type(addressField(), typed)
    }

    await user.click(applyButton())

    noDialog()
    expect(addressField()).toHaveFocus()
    expect(addressField()).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])
  })

  it('replaces the path only once every step has a place', async () => {
    const { bodies, user } = await open({ [APPLY]: status(500) })
    const reason = labels.missingPlaces(['Stage'])

    expect(replace(steps())).toBeDisabled()
    expect(replace(steps())).toHaveAccessibleDescription(reason)
    await user.type(placeField(), 'Nantes')
    expect(replace(steps())).toBeEnabled()
    expect(screen.queryByText(reason)).not.toBeInTheDocument()
    await user.click(replace(steps()))

    await user.clear(placeField())
    await user.type(placeField(), '  ')
    expect(keep(steps())).toBeChecked()
    expect(replace(steps())).toBeDisabled()
    await user.click(replace(skills()))
    await user.click(applyButton())

    await waitFor(() =>
      expect(bodies).toEqual([{ proposalExpiresAt: EXPIRES_AT, replace: ['skills'] }]),
    )
    await user.type(placeField(), 'a'.repeat(121))
    expect(placeField()).toHaveAttribute('aria-invalid', 'true')
    expect(replace(steps())).toBeDisabled()
  })

  it('adds neither a link already there nor more than ten links', async () => {
    const current = Array.from({ length: 9 }, (_, index) => ({
      kind: 'other',
      label: `Lien ${index}`,
      url:
        index === 0
          ? 'https://github.com/camille'
          : `https://example.com/${index}`,
    }))
    const other = { kind: 'other' as const, label: 'Blog', url: 'https://blog.example.com/' }
    const { user } = await open({
      [PROFILE]: json({ ...CURRENT_PROFILE, links: current }),
      [PROPOSAL_CALL]: pending({ links: [...PROPOSAL.links, other] }),
    })

    expect(box(links(), 'Code')).toBeDisabled()
    expect(box(links(), 'Code')).toHaveAccessibleDescription(
      expect.stringContaining(labels.linkPresent),
    )
    expect(screen.queryByText(labels.linksFull(10))).not.toBeInTheDocument()

    await user.click(box(links(), 'Site'))

    expect(box(links(), 'Blog')).toBeDisabled()
    expect(box(links(), 'Site')).toBeEnabled()
    expect(links().getByText(labels.linksFull(10))).toBeInTheDocument()
  })

  it('adds no more projects than the plan allows', async () => {
    const { user } = await open({ [QUOTA]: quotaOf({ maxProjects: 2 }) })

    await user.click(box(projects(), 'Jeu'))

    expect(box(projects(), 'Sans adresse')).toBeDisabled()
    expect(box(projects(), 'Jeu')).toBeEnabled()
    expect(projects().getByText(labels.projectsFull(2))).toBeInTheDocument()
  })

  it('asks before leaving with choices', async () => {
    const { user, address } = await open()
    await user.click(box(links(), 'Site'))

    await user.click(screen.getByRole('link', { name: labels.back }))

    expect(dialog().getByText(leave.title)).toBeInTheDocument()
    expect(address()).toBe('/cv-import')
  })

  it.each([
    [
      'the project limit',
      refusal(409, { error: 'Project limit reached' }),
      `${labels.projectLimit} ${labels.unchanged}`,
    ],
    [
      'the link limit',
      refusal(400, { error: 'Too many links', field: 'links' }),
      `${labels.linkLimit} ${labels.unchanged}`,
    ],
    [
      'a field the screen does not have',
      refusal(400, { error: 'Missing field', field: 'projects.0.demoUrl' }),
      `${apiErrors.unexpected} ${labels.unchanged}`,
    ],
    ['a network failure', offline, `${apiErrors.network} ${labels.retrySafe}`],
    ['a server error', status(500), `${apiErrors.server} ${labels.retrySafe}`],
  ])('keeps the choices after %s', async (_, reply, message) => {
    const { calls, user } = await open({ [APPLY]: reply })
    await user.click(box(links(), 'Site'))

    await user.click(applyButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(box(links(), 'Site')).toBeChecked()
    await user.click(applyButton())
    await waitFor(() => expect(writes(calls)).toEqual([APPLY, APPLY]))
  })

  it('closes the dialog and focuses the refusal', async () => {
    const { user } = await open({ [PORTFOLIO_CALL]: published, [APPLY]: status(500) })
    await user.click(box(links(), 'Site'))
    await user.click(applyButton())

    await user.click(dialog().getByRole('button', { name: labels.apply }))

    await waitFor(noDialog)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
    expect(box(links(), 'Site')).toBeChecked()
  })

  it.each([
    ['a project address', 'projects.1.demoUrl', addressField, 'draft'],
    ['a project address', 'projects.1.demoUrl', addressField, 'published'],
    ['a place', 'path.1.place', placeField, 'draft'],
    ['a place', 'path.1.place', placeField, 'published'],
  ])('shows a refusal of %s on %s, on a %s portfolio', async (_, name, field, state) => {
    const { user } = await open({
      ...(state === 'published' && { [PORTFOLIO_CALL]: published }),
      [APPLY]: refusal(400, { error: 'Invalid field', field: name }),
    })
    await user.type(placeField(), 'Nantes')
    await user.click(replace(steps()))
    await user.click(box(projects(), 'Sans adresse'))
    await user.type(addressField(), 'https://outil.example.com/')

    await user.click(applyButton())
    if (state === 'published') {
      await user.click(dialog().getByRole('button', { name: labels.apply }))
    }

    await waitFor(() => expect(field()).toHaveFocus())
    noDialog()
    expect(field()).toHaveAccessibleDescription(
      expect.stringContaining(`${form.refused} ${labels.unchanged}`),
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that the proposal is gone, then reads the state again', async () => {
    const { replies, user } = await open({
      [APPLY]: refusal(404, { error: 'gone', code: 'cv_proposal_not_found' }),
    })
    await user.click(box(links(), 'Site'))
    replies[PROPOSAL_CALL] = json({ proposal: null, expiresAt: EXPIRES_AT })

    await user.click(applyButton())

    expect(await outcome(labels.outcomes.proposalGone)).toHaveFocus()
    expect(await screen.findByText(labels.expired, { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: labels.seeHome })).not.toBeInTheDocument()
  })

  it('starts from nothing when a newer proposal replaced the one shown', async () => {
    const { replies, user } = await open({
      [APPLY]: refusal(404, { error: 'gone', code: 'cv_proposal_not_found' }),
    })
    await user.click(box(links(), 'Site'))
    replies[PROPOSAL_CALL] = json({ proposal: PROPOSAL, expiresAt: '2027-01-01T10:00:00.000Z' })

    await user.click(applyButton())

    await outcome(labels.outcomes.proposalGone)
    await screen.findByRole('button', { name: labels.apply })
    expect(box(links(), 'Site')).not.toBeChecked()
  })

  it.each([
    ['expired', json({ proposal: null, expiresAt: EXPIRES_AT }), {}, labels.expired],
    ['applied', nothing, { [PREVIOUS]: version() }, labels.applied],
    ['absent', nothing, {}, labels.nothingToReview],
  ])('says when the proposal is %s', async (state, proposal, more, message) => {
    stub({ [PROPOSAL_CALL]: proposal, ...more })
    renderApp('/cv-import')

    expect(await screen.findByText(message, { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: labels.apply })).not.toBeInTheDocument()
    const again = screen.queryByRole('link', { name: labels.importAgain })
    if (state === 'expired') {
      expect(again).toHaveAttribute('href', '/')
    } else {
      expect(again).not.toBeInTheDocument()
    }
    expect(Boolean(screen.queryByRole('button', { name: previousLabels.open }))).toBe(
      state === 'applied',
    )
  })

  it('reports a failed reading and reads again', async () => {
    const { replies } = stub({ [PROPOSAL_CALL]: status(500) })
    renderApp('/cv-import')
    const user = userEvent.setup()

    expect(await screen.findByRole('alert')).toHaveTextContent(apiErrors.server)
    replies[PROPOSAL_CALL] = pending()
    await user.click(screen.getByRole('button', { name: common.retry }))

    expect(await screen.findByRole('button', { name: labels.apply })).toBeInTheDocument()
  })
})

async function openRestore(replies: Record<string, Reply> = {}) {
  const api = stub({ [PROPOSAL_CALL]: nothing, [PREVIOUS]: version(), ...replies })
  renderApp('/cv-import')
  const user = userEvent.setup()
  const trigger = await screen.findByRole('button', { name: previousLabels.open })
  await user.click(trigger)
  return { ...api, user, trigger }
}

const confirmRestore = () => dialog().getByRole('button', { name: previousLabels.confirm })

describe('going back to the previous version', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('always asks first, and sends nothing when cancelled', async () => {
    const { calls, user, trigger } = await openRestore()

    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(previousLabels.effect)
    expect(dialog().queryByText(previousLabels.lost)).not.toBeInTheDocument()
    expect(dialog().queryByText(labels.siteChanges, { exact: false })).not.toBeInTheDocument()
    await user.click(dialog().getByRole('button', { name: labels.cancel }))

    noDialog()
    expect(trigger).toHaveFocus()
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['nothing changed since', false, {}],
    ['content changed since', true, { discardChanges: true }],
  ])('goes back when %s', async (_, modified, body) => {
    const { calls, bodies, replies, user } = await openRestore({
      [PORTFOLIO_CALL]: published,
      [PREVIOUS]: version(modified),
      [RESTORE]: status(204),
    })

    expect(Boolean(dialog().queryByText(previousLabels.lost))).toBe(modified)
    expect(dialog().getByText(labels.siteChanges, { exact: false })).toHaveTextContent(
      PORTFOLIO.url,
    )
    replies[PREVIOUS] = json({ previousVersion: null })
    await user.click(confirmRestore())

    expect(await outcome(labels.outcomes.restored)).toHaveFocus()
    expect(await screen.findByText(labels.nothingToReview)).toBeInTheDocument()
    expect(bodies).toEqual([body])
    expect(writes(calls)).toEqual([RESTORE])
    noDialog()
  })

  it('asks a second time when the content changed meanwhile', async () => {
    const changed = { error: 'changed', code: 'cv_imported_content_changed' }
    const { bodies, replies, user } = await openRestore({ [RESTORE]: refusal(409, changed) })

    await user.click(confirmRestore())

    expect(await dialog().findByRole('alert')).toHaveTextContent(previousLabels.lost)
    expect(bodies).toEqual([{}])

    replies[RESTORE] = status(204)
    replies[PREVIOUS] = json({ previousVersion: null })
    await user.click(confirmRestore())

    await outcome(labels.outcomes.restored)
    expect(bodies).toEqual([{}, { discardChanges: true }])
  })

  it('cannot be closed while sending, and sends once', async () => {
    const { calls, user } = await openRestore({ [RESTORE]: deferred().reply })

    await user.dblClick(confirmRestore())
    await user.keyboard('{Escape}')
    await user.click(dialog().getByRole('button', { name: labels.cancel }))

    expect(dialog().getByText(previousLabels.restoring)).toHaveAttribute('role', 'status')
    expect(writes(calls)).toEqual([RESTORE])
  })

  it('keeps the dialog open after a failure', async () => {
    const { user } = await openRestore({ [RESTORE]: offline })

    await user.click(confirmRestore())

    expect(await dialog().findByRole('alert')).toHaveTextContent(apiErrors.network)
    expect(confirmRestore()).toHaveAttribute('aria-disabled', 'false')
  })

  it('says that the previous version is gone', async () => {
    const gone = { error: 'gone', code: 'cv_previous_version_not_found' }
    const { replies, user } = await openRestore({ [RESTORE]: refusal(404, gone) })
    replies[PREVIOUS] = json({ previousVersion: null })

    await user.click(confirmRestore())

    expect(await outcome(labels.outcomes.versionGone)).toHaveFocus()
    expect(await screen.findByText(labels.nothingToReview)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: previousLabels.open })).not.toBeInTheDocument()
  })
})
