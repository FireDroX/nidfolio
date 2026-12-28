import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, deferred, offline, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const READ = 'GET /api/portfolio/projects'
const QUOTA = 'GET /api/portfolio/projects/quota'
const LIST = 'GET /api/portfolio/projects/github'
const IMPORT = 'POST /api/portfolio/projects/github'

const { githubImport: labels, common, apiErrors, projects: projectLabels } = texts

const repository = (id: number, name: string, changes: object = {}) => ({
  id,
  name,
  description: null,
  language: null,
  url: `https://github.com/ada/${name}`,
  fork: false,
  pushedAt: null,
  imported: false,
  ...changes,
})

const ORBITE = repository(1, 'orbite', {
  description: 'Un jeu de gravité',
  language: 'TypeScript',
  pushedAt: '2026-03-14T12:00:00Z',
})
const COMETE = repository(2, 'Comète')
const ATLAS = repository(3, 'atlas', { imported: true })
const REPOSITORIES = [ORBITE, COMETE, ATLAS]

const listOf = (repositories: object[], truncated = false) => json({ repositories, truncated })
const created = (id: number) => ({ id, status: 201, project: {} })
const refused = (id: number, code: number, error: string) => ({ id, status: code, error })

function resultsOf(...results: Array<{ id: number; status: number; error?: string }>): Reply {
  const succeeded = results.some(({ status }) => status === 201)
  const [first] = results
  return succeeded
    ? json({ results }, 201)
    : json({ results, error: first.error }, first.status)
}

const UNAVAILABLE = 'GitHub is unavailable'
const RATE_LIMITED = 'GitHub rate limit reached, try again later'

function stub(repositories: object[], replies: Record<string, Reply>) {
  return stubApi({
    [ME]: account,
    [READ]: json([]),
    [QUOTA]: quotaOf(),
    [LIST]: listOf(repositories),
    ...replies,
  })
}

async function open(replies: Record<string, Reply> = {}, repositories: object[] = REPOSITORIES) {
  const api = stub(repositories, replies)
  const app = renderApp('/projects/import')
  await screen.findByRole('button', { name: labels.submit })
  return { ...api, ...app, user: userEvent.setup() }
}

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })
const submitButton = () => screen.getByRole('button', { name: labels.submit })
const retryButton = () => screen.queryByRole('button', { name: common.retry })
const searchField = () => screen.getByRole('searchbox', { name: labels.search })
const panel = (name: string) => screen.findByRole('group', { name })
const lines = () => screen.getAllByRole('listitem').map((item) => item.textContent)

describe('GithubImportPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows what helps to choose and searches by name, keeping the selection', async () => {
    const { user, calls } = await open()

    expect(box('orbite')).toHaveAccessibleDescription(
      `TypeScript ${labels.updated('14 mars 2026')} Un jeu de gravité`,
    )
    expect(box('Comète')).toHaveAccessibleDescription('')
    expect(screen.queryByText(labels.truncated)).not.toBeInTheDocument()

    await user.click(box('orbite'))
    await user.type(searchField(), '  COMETE {Enter}')

    expect(screen.getAllByRole('checkbox')).toEqual([box('Comète')])
    expect(screen.getByText(labels.selected(1, 5))).toBeInTheDocument()
    expect(calls).not.toContain(IMPORT)

    await user.type(searchField(), 'zzz')

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.getByText(labels.noMatch)).toHaveAttribute('role', 'status')

    await user.clear(searchField())

    expect(box('orbite')).toBeChecked()
  })

  it('says that only the most recent repositories are shown', async () => {
    await open({ [LIST]: listOf(REPOSITORIES, true) })

    expect(screen.getByText(labels.truncated)).toBeInTheDocument()
  })

  it('selects a repository from anywhere in its row', async () => {
    const { user } = await open()

    await user.click(screen.getByText('Un jeu de gravité'))
    expect(box('orbite')).toBeChecked()

    await user.click(screen.getByText('TypeScript'))
    expect(box('orbite')).not.toBeChecked()

    await user.click(screen.getByText(labels.imported))
    expect(box('atlas')).not.toBeChecked()
  })

  it('marks an imported repository and refuses to select it', async () => {
    const { user } = await open()

    expect(box('atlas')).toBeDisabled()
    expect(box('atlas')).toHaveAccessibleDescription(labels.imported)

    await user.click(box('atlas'))

    expect(box('atlas')).not.toBeChecked()
    expect(screen.getByText(labels.selected(0, 5))).toBeInTheDocument()
  })

  it('stops the selection at the places left', async () => {
    const { user } = await open({
      [READ]: json([project('aaaaaaaaaaaaaaaa', 'Nova')]),
      [QUOTA]: quotaOf({ maxProjects: 2 }),
    })

    expect(screen.getByRole('group', { name: labels.list })).toHaveAccessibleDescription(
      labels.quota(1, 2),
    )

    await user.click(box('orbite'))

    expect(box('Comète')).toBeDisabled()
    expect(box('orbite')).toBeEnabled()
    expect(screen.getByText(labels.selected(1, 1))).toBeInTheDocument()

    await user.click(box('orbite'))

    expect(box('Comète')).toBeEnabled()
  })

  it('explains that no place is left', async () => {
    const { user, calls } = await open({ [QUOTA]: quotaOf({ maxProjects: 0 }) })

    expect(screen.getByText(labels.full)).toBeInTheDocument()
    expect(box('orbite')).toBeDisabled()
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true')

    await user.click(submitButton())

    expect(calls).not.toContain(IMPORT)
  })

  it('selects 30 repositories at most per import', async () => {
    const many = Array.from({ length: 31 }, (_, index) => repository(index + 1, `repo-${index + 1}`))
    await open({ [QUOTA]: quotaOf({ maxProjects: null }) }, many)

    screen.getAllByRole('checkbox').slice(0, 30).forEach((checkbox) => fireEvent.click(checkbox))

    expect(screen.getByText(labels.perImport(30))).toBeInTheDocument()
    expect(screen.getByText(labels.selected(30, 30))).toBeInTheDocument()
    expect(box('repo-31')).toBeDisabled()
  })

  it('returns to the projects with the new ones and the outcomes', async () => {
    const api = stub(REPOSITORIES, { [IMPORT]: resultsOf(created(1), created(2)) })
    const { address } = renderApp('/projects')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: labels.title }))
    await screen.findByRole('button', { name: labels.submit })
    api.replies[READ] = json([project('aaaaaaaaaaaaaaaa', 'Orbite')])

    await user.click(box('Comète'))
    await user.click(box('orbite'))
    await user.click(submitButton())

    expect(await screen.findByRole('heading', { name: 'Orbite' })).toBeInTheDocument()
    expect(address()).toBe('/projects')
    expect(screen.getByRole('region', { name: labels.result })).toBeInTheDocument()
    expect(lines()).toEqual(
      expect.arrayContaining([
        `orbite : ${labels.statuses.imported}`,
        `Comète : ${labels.statuses.imported}`,
      ]),
    )
    expect(api.bodies).toEqual([{ repositories: [1, 2] }])
  })

  it('returns to the projects with the reason of each refusal', async () => {
    const repositories = [ORBITE, COMETE, repository(4, 'nova')]
    const { user, address } = await open(
      {
        [IMPORT]: resultsOf(
          created(1),
          refused(2, 404, 'Repository not found'),
          refused(4, 409, 'Repository already imported'),
        ),
      },
      repositories,
    )

    await user.click(box('orbite'))
    await user.click(box('Comète'))
    await user.click(box('nova'))
    await user.click(submitButton())

    await screen.findByRole('button', { name: projectLabels.add })
    expect(address()).toBe('/projects')
    expect(lines()).toEqual(
      expect.arrayContaining([
        `Comète : ${labels.statuses.refused}. ${labels.reasons['Repository not found']}`,
        `nova : ${labels.statuses.present}`,
      ]),
    )
  })

  it.each([
    [409, 'Project limit reached' as const],
    [404, 'Repository not found' as const],
  ])('stays on the page when everything is refused with a %i', async (code, error) => {
    const { user, address } = await open({
      [IMPORT]: resultsOf(refused(1, code, error), refused(2, code, error)),
    })

    await user.click(box('orbite'))
    await user.click(box('Comète'))
    await user.click(submitButton())

    const shown = await panel(labels.nothingImported)
    expect(shown).toHaveFocus()
    expect(shown).toHaveTextContent(`orbite : ${labels.statuses.refused}. ${labels.reasons[error]}`)
    expect(shown).toHaveTextContent(`Comète : ${labels.statuses.refused}. ${labels.reasons[error]}`)
    expect(address()).toBe('/projects/import')
    expect(retryButton()).not.toBeInTheDocument()
    expect(box('orbite')).not.toBeChecked()
    expect(box('orbite').disabled).toBe(code === 409)
  })

  it('keeps the selection when GitHub fails and sends it again', async () => {
    const { user, address, bodies } = await open({
      [IMPORT]: resultsOf(refused(1, 503, UNAVAILABLE), refused(2, 503, UNAVAILABLE)),
    })

    await user.click(box('orbite'))
    await user.click(box('Comète'))
    await user.click(submitButton())

    const shown = await panel(labels.interrupted)
    expect(shown).toHaveTextContent(labels.reasons[UNAVAILABLE])
    expect(address()).toBe('/projects/import')
    expect(box('orbite')).toBeChecked()
    expect(box('Comète')).toBeChecked()

    await user.click(retryButton()!)

    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1]).toEqual(bodies[0])
  })

  it('sends again only what was not imported', async () => {
    const { user, address, bodies, replies } = await open({
      [IMPORT]: resultsOf(created(1), refused(2, 503, RATE_LIMITED)),
    })

    await user.click(box('orbite'))
    await user.click(box('Comète'))
    await user.click(submitButton())

    await panel(labels.interrupted)
    expect(box('orbite')).toBeDisabled()
    expect(box('orbite')).toHaveAccessibleDescription(expect.stringContaining(labels.imported))
    expect(box('Comète')).toBeChecked()
    expect(screen.getByText(labels.quota(4, 5))).toBeInTheDocument()

    replies[IMPORT] = resultsOf(created(2))
    await user.click(retryButton()!)

    await screen.findByRole('button', { name: projectLabels.add })
    expect(address()).toBe('/projects')
    expect(bodies).toEqual([{ repositories: [1, 2] }, { repositories: [2] }])
  })

  it('keeps the selection after a network failure', async () => {
    const { user, replies, address } = await open({ [IMPORT]: offline })

    await user.click(box('orbite'))
    await user.click(submitButton())

    const shown = await panel(`${apiErrors.network} ${labels.uncertain}`)
    expect(shown).toHaveFocus()
    expect(box('orbite')).toBeChecked()

    replies[IMPORT] = resultsOf(created(1))
    await user.click(retryButton()!)

    await screen.findByRole('button', { name: projectLabels.add })
    expect(address()).toBe('/projects')
  })

  it('offers no retry without a linked GitHub account', async () => {
    const { user } = await open({ [IMPORT]: json({ error: 'No GitHub account linked' }, 409) })

    await user.click(box('orbite'))
    await user.click(submitButton())

    expect(await panel(labels.reasons['No GitHub account linked'])).toHaveFocus()
    expect(retryButton()).not.toBeInTheDocument()
    expect(box('orbite')).toBeChecked()
  })

  it('explains a failed load and loads again', async () => {
    const api = stub(REPOSITORIES, { [LIST]: json({ error: RATE_LIMITED }, 503) })
    renderApp('/projects/import')
    const user = userEvent.setup()

    expect(await screen.findByRole('alert')).toHaveTextContent(labels.reasons[RATE_LIMITED])

    api.replies[LIST] = listOf(REPOSITORIES)
    await user.click(retryButton()!)

    expect(await screen.findByRole('checkbox', { name: 'orbite' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: labels.title })).toHaveFocus()
  })

  it('explains an empty list and offers to add a project by hand', async () => {
    stub([], {})
    renderApp('/projects/import')

    expect(await screen.findByText(labels.empty)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: labels.addByHand })).toHaveAttribute(
      'href',
      '/projects',
    )
    expect(screen.queryByRole('button', { name: labels.submit })).not.toBeInTheDocument()
  })

  it('works with the keyboard alone and sends once', async () => {
    const pending = deferred()
    const { user, bodies, address } = await open({ [IMPORT]: pending.reply }, [ORBITE])

    searchField().focus()
    await user.tab()
    expect(box('orbite')).toHaveFocus()
    await user.keyboard(' ')
    await user.tab()
    expect(submitButton()).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')

    expect(screen.getByText(labels.importing)).toBeInTheDocument()
    expect(submitButton()).toHaveFocus()
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true')
    await user.click(box('orbite'))
    expect(box('orbite')).toBeChecked()
    expect(bodies).toEqual([{ repositories: [1] }])

    await act(async () => pending.resolve(Response.json({ results: [created(1)] })))

    await screen.findByRole('button', { name: projectLabels.add })
    expect(address()).toBe('/projects')
  })

  it('does not bring back a user who left during the import', async () => {
    const pending = deferred()
    const { user, address } = await open({ [IMPORT]: pending.reply })

    await user.click(box('orbite'))
    await user.click(submitButton())
    await user.click(screen.getByRole('link', { name: texts.layout.account }))
    await act(async () => pending.resolve(Response.json({ results: [created(1)] })))

    expect(address()).toBe('/account')
  })
})
