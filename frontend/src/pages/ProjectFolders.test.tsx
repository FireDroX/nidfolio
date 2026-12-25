import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, deferred, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const READ = 'GET /api/portfolio/projects'
const QUOTA = 'GET /api/portfolio/projects/quota'
const REPOSITORIES = 'GET /api/portfolio/projects/github'
const FOLDERS = 'GET /api/portfolio/projects/github/11/folders'
const CREATE = 'POST /api/portfolio/projects/bundle/github'

const { projects: labels, collection, list } = texts
const { bundle } = labels
const { folder } = bundle
const URL = 'https://github.com/ada/orbite'
const ORBITE = project('aaaaaaaaaaaaaaaa', 'Orbite', { repoUrl: URL, source: 'github' })
const REPLACE = `PUT /api/portfolio/projects/${ORBITE.publicId}/bundle/github`

const repositories = json({
  repositories: [
    { id: 10, name: 'autre', url: 'https://github.com/ada/autre' },
    { id: 11, name: 'orbite', url: URL },
  ],
  truncated: false,
})
const folders = (...found: string[]) => json({ folders: found, truncated: false })
const published = (ignored: string[] = []) =>
  json({ project: { ...ORBITE, playable: true }, warnings: [], ignored })

async function open(replies: Record<string, Reply> = {}) {
  const api = stubApi({
    [ME]: account,
    [READ]: json([ORBITE]),
    [QUOTA]: quotaOf(),
    [REPOSITORIES]: repositories,
    [FOLDERS]: folders('docs', ''),
    ...replies,
  })
  renderApp('/projects')
  await screen.findByRole('button', { name: labels.add })
  return { ...api, user: userEvent.setup() }
}

const action = { name: list.action(bundle.open, 'Orbite') }
const panel = () => within(screen.getByRole('form', action))
const newForm = () => within(screen.getByRole('form', { name: labels.newHeading }))
const openPanel = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', action))

afterEach(() => vi.unstubAllGlobals())

describe('publishing a folder of a repository', () => {
  it('preselects the repository of the project and its first folder', async () => {
    const api = await open({ [REPLACE]: published(['CNAME']) })
    await openPanel(api.user)

    expect(panel().getByRole('radio', { name: bundle.source.repository })).toBeChecked()
    const select = await panel().findByLabelText(folder.folder)
    expect(panel().getByLabelText(folder.repository)).toHaveValue('11')
    expect(select).toHaveValue('docs')
    expect(within(select).getByRole('option', { name: folder.root })).toBeInTheDocument()

    await api.user.selectOptions(select, '')
    await api.user.click(panel().getByRole('button', { name: folder.send }))

    expect(await screen.findByText('CNAME')).toBeInTheDocument()
    expect(api.bodies.at(-1)).toEqual({ repositoryId: 11, folder: '' })
  })

  it('explains that no folder can be published, the ZIP staying possible', async () => {
    const api = await open({ [FOLDERS]: folders() })
    await openPanel(api.user)

    expect(await panel().findByText(folder.none)).toBeInTheDocument()
    expect(panel().getByRole('button', { name: folder.send })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await api.user.click(panel().getByRole('radio', { name: bundle.source.zip }))
    expect(panel().getByLabelText(bundle.field)).toBeInTheDocument()
  })

  it('tells why GitHub could not be read, then tries again', async () => {
    let failing = true
    const api = await open({
      [REPOSITORIES]: () =>
        failing
          ? Response.json({ error: 'GitHub is unavailable' }, { status: 503 })
          : repositories(),
    })
    await openPanel(api.user)

    expect(await panel().findByRole('alert')).toHaveTextContent(
      texts.githubImport.reasons['GitHub is unavailable'],
    )
    failing = false
    await api.user.click(panel().getByRole('button', { name: texts.common.retry }))

    expect(await panel().findByLabelText(folder.folder)).toHaveValue('docs')
  })

  it('keeps the project and speaks of the folder when it is refused', async () => {
    const api = await open({
      [REPLACE]: json({ error: 'no', field: 'file', code: 'missing_index' }, 400),
    })
    await openPanel(api.user)
    await panel().findByLabelText(folder.folder)
    await api.user.click(panel().getByRole('button', { name: folder.send }))

    expect(await panel().findByRole('alert')).toHaveTextContent(
      bundle.folderRefusals.missing_index(),
    )
  })

  it('does not take a repository that disappeared for a removed project', async () => {
    const api = await open({ [REPLACE]: json({ error: 'Repository not found' }, 404) })
    await openPanel(api.user)
    await panel().findByLabelText(folder.folder)
    await api.user.click(panel().getByRole('button', { name: folder.send }))

    expect(await panel().findByRole('alert')).toHaveTextContent(
      texts.githubImport.reasons['Repository not found'],
    )
  })

  it('says what is missing while the repositories are not listed', async () => {
    const api = await open({ [REPOSITORIES]: deferred().reply })
    await api.user.click(screen.getByRole('button', { name: labels.add }))
    await api.user.type(newForm().getByLabelText(labels.name), 'Delta')
    await api.user.click(newForm().getByRole('radio', { name: bundle.source.repository }))
    await api.user.click(newForm().getByRole('button', { name: collection.create }))

    expect(newForm().getByText(folder.missing)).toHaveFocus()
    expect(api.calls).not.toContain(CREATE)
  })

  it('creates a project from a folder and fills the empty repository address', async () => {
    const api = await open({ [CREATE]: published() })
    await api.user.click(screen.getByRole('button', { name: labels.add }))
    await api.user.type(newForm().getByLabelText(labels.name), 'Delta')
    await api.user.click(newForm().getByRole('radio', { name: bundle.source.repository }))
    await api.user.click(newForm().getByRole('button', { name: collection.create }))
    expect(await newForm().findByText(folder.missing)).toBeInTheDocument()

    await api.user.selectOptions(await newForm().findByLabelText(folder.repository), '11')
    await newForm().findByLabelText(folder.folder)
    expect(newForm().getByLabelText(labels.repository)).toHaveValue(URL)
    await api.user.click(newForm().getByRole('button', { name: collection.create }))

    await waitFor(() => expect(api.calls).toContain(CREATE))
    expect(api.bodies).toContainEqual({
      project: { name: 'Delta', repoUrl: URL },
      repositoryId: 11,
      folder: 'docs',
    })
  })
})
