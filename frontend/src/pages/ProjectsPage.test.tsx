import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  account,
  deferred,
  offline,
  PORTFOLIO,
  status,
  stubApi,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { PREVIEW_DEBOUNCE_MS } from '#hooks/usePreview'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const READ = 'GET /api/portfolio/projects'
const QUOTA = 'GET /api/portfolio/projects/quota'
const CREATE = 'POST /api/portfolio/projects'
const ORDER = 'PUT /api/portfolio/projects/order'
const PREVIEW = 'POST /api/portfolio/preview'
const patchOf = (id: string) => `PATCH /api/portfolio/projects/${id}`
const deleteOf = (id: string) => `DELETE /api/portfolio/projects/${id}`

const { projects: labels, collection, list, form: formTexts, leave } = texts

const ORBITE = project('aaaaaaaaaaaaaaaa', 'Orbite', { type: 'game', featured: true })
const ATLAS = project('bbbbbbbbbbbbbbbb', 'Atlas', { published: false })
const COMETE = project('cccccccccccccccc', 'Comete')
const PROJECTS = [ORBITE, ATLAS, COMETE]

const limitOf = (maxProjects: number | null) => quotaOf({ maxProjects })
const refusal = (field?: string, code = 400) => json({ error: 'Refused by the server', field }, code)
const portfolioWith = (changes: object) => json({ ...PORTFOLIO, ...changes })

async function open(items = PROJECTS, replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [READ]: json(items), [QUOTA]: limitOf(5), ...replies })
  const app = renderApp('/projects')
  await screen.findByRole('button', { name: labels.add })
  return { ...api, ...app, user: userEvent.setup() }
}

const addButton = () => screen.getByRole('button', { name: labels.add })
const button = (action: string, name: string) =>
  screen.getByRole('button', { name: list.action(action, name) })
const editButton = (name: string) => button(collection.edit, name)
const published = (name: string) =>
  screen.getByRole('switch', { name: list.action(labels.published, name) })
const featured = (name: string) =>
  screen.getByRole('switch', { name: list.action(labels.feature, name) })
const card = (name: string) =>
  within(screen.getByRole('heading', { level: 2, name }).closest('li')!)
const titles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('heading', { level: 2 })
    .map((node) => node.textContent)
const newForm = () => within(screen.getByRole('form', { name: labels.newHeading }))
const editForm = (name: string) =>
  within(screen.getByRole('form', { name: labels.editHeading(name) }))

type Scope = ReturnType<typeof newForm>
const input = (scope: Scope, label: string) => scope.getByLabelText<HTMLInputElement>(label)
const nameField = (scope: Scope) => input(scope, labels.name)
const addressField = (scope: Scope) => input(scope, labels.address)
const demoField = (scope: Scope) => input(scope, labels.demo)
const repoField = (scope: Scope) => input(scope, labels.repository)
const stackField = (scope: Scope) => input(scope, labels.stack)
const contributorsField = (scope: Scope) => input(scope, labels.contributors)
const typeField = (scope: Scope) => input(scope, labels.type)
const frenchField = (scope: Scope) => input(scope, formTexts.french(labels.description))
const englishField = (scope: Scope) => input(scope, formTexts.optionalEnglish(labels.description))
const submit = (scope: Scope, name = collection.save) => scope.getByRole('button', { name })

const writes = (calls: string[]) =>
  calls.filter((call) => !call.startsWith('GET ') && call !== PREVIEW)
const paste = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

function stubTab() {
  const tab = { opener: window as unknown, location: { replace: vi.fn() }, close: vi.fn() }
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  return { tab, openWindow }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ProjectsPage list', () => {
  it('is reached from the navigation', async () => {
    stubApi({ [ME]: account, [READ]: json(PROJECTS), [QUOTA]: limitOf(5) })
    const { address } = renderApp('/')

    await userEvent.click(await screen.findByRole('link', { name: texts.layout.projects }))

    await screen.findByRole('button', { name: labels.add })
    expect(address()).toBe('/projects')
    expect(document.title).toContain(labels.title)
  })

  it('shows each project with its type and state', async () => {
    await open()

    expect(titles()).toEqual(['Orbite', 'Atlas', 'Comete'])
    expect(card('Orbite').getByText(labels.types.game)).toBeInTheDocument()
    expect(card('Orbite').getByText(labels.featured)).toBeInTheDocument()
    expect(published('Orbite')).toBeChecked()
    expect(featured('Orbite')).toBeChecked()
    expect(featured('Orbite')).toHaveAccessibleDescription(labels.featureHint)
    expect(published('Atlas')).not.toBeChecked()
    expect(card('Atlas').getByText(labels.hidden)).toBeInTheDocument()
    expect(featured('Atlas')).not.toBeChecked()
  })

  it('says whether a project is playable or a link only', async () => {
    await open([ORBITE, { ...ATLAS, playable: true }])

    expect(card('Orbite').getByText(labels.linkOnly)).toBeInTheDocument()
    expect(card('Orbite').queryByText(labels.playable)).not.toBeInTheDocument()
    expect(card('Atlas').getByText(labels.playable)).toBeInTheDocument()
    expect(card('Atlas').queryByText(labels.linkOnly)).not.toBeInTheDocument()
  })

  it('highlights the addition only while there is nothing to show', async () => {
    const { user } = await open([])
    expect(addButton()).toHaveAttribute('data-variant', 'mark')

    await user.click(addButton())

    expect(addButton()).toHaveAttribute('data-variant', 'outline')
    expect(submit(newForm(), collection.create)).toHaveAttribute('data-variant', 'mark')
  })

  it('does not highlight the addition once there is a project', async () => {
    await open()

    expect(addButton()).toHaveAttribute('data-variant', 'outline')
  })

  it('offers the way to add a project to an empty list', async () => {
    await open([])

    expect(screen.getByText(labels.empty)).toBeInTheDocument()
    expect(screen.getByText(labels.example)).toBeInTheDocument()
    expect(addButton()).toHaveAccessibleDescription('0 projet sur 5.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it.each([
    [READ, offline, texts.apiErrors.network],
    [QUOTA, status(500), texts.apiErrors.server],
  ])('reports a failure of %s and retries', async (call, reply, message) => {
    const { replies } = stubApi({
      [ME]: account,
      [READ]: json(PROJECTS),
      [QUOTA]: limitOf(5),
      [call]: reply,
    })
    renderApp('/projects')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    replies[READ] = json(PROJECTS)
    replies[QUOTA] = limitOf(5)
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    await screen.findByRole('button', { name: labels.add })
  })
})

describe('ProjectsPage quota', () => {
  it.each([
    [PROJECTS, 5, '3 projets sur 5.'],
    [[ORBITE], 5, '1 projet sur 5.'],
    [PROJECTS, null, '3 projets'],
    [[ORBITE], null, '1 projet'],
  ])('counts the projects against the plan', async (items, max, text) => {
    await open(items, { [QUOTA]: limitOf(max) })

    expect(addButton()).toHaveAccessibleDescription(text)
    expect(addButton()).toHaveAttribute('aria-disabled', 'false')
  })

  it('disables the addition and explains why once the limit is reached', async () => {
    const { user } = await open(PROJECTS, { [QUOTA]: limitOf(3) })

    expect(addButton()).toHaveAttribute('aria-disabled', 'true')
    expect(addButton()).toHaveAccessibleDescription(labels.full('3 projets sur 3'))

    await user.click(addButton())

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('follows a deletion and a creation', async () => {
    const created = project('dddddddddddddddd', 'Delta')
    const { user } = await open(PROJECTS, {
      [deleteOf(ATLAS.publicId)]: status(204),
      [CREATE]: json(created, 201),
    })

    await user.click(button(list.remove, 'Atlas'))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove }),
    )
    await waitFor(() => expect(addButton()).toHaveAccessibleDescription('2 projets sur 5.'))

    await user.click(addButton())
    await user.type(nameField(newForm()), 'Delta')
    await user.type(demoField(newForm()), 'https://example.com/delta')
    await user.click(submit(newForm(), collection.create))

    await waitFor(() => expect(addButton()).toHaveAccessibleDescription('3 projets sur 5.'))
  })

  it.each([
    ['', json(PROJECTS)],
    [', even when the list cannot be read again', status(500)],
  ])('says that the server limit is reached and keeps the input%s', async (_, reread) => {
    const { replies, calls, user } = await open(PROJECTS, { [CREATE]: refusal(undefined, 409) })

    await user.click(addButton())
    await user.type(nameField(newForm()), 'Delta')
    await user.type(demoField(newForm()), 'https://example.com/delta')
    replies[READ] = reread
    replies[QUOTA] = limitOf(3)
    await user.click(submit(newForm(), collection.create))

    expect(await screen.findByRole('alert')).toHaveTextContent(labels.limitReached)
    expect(nameField(newForm())).toHaveValue('Delta')
    expect(demoField(newForm())).toHaveValue('https://example.com/delta')
    expect(calls.filter((call) => call === READ).length).toBeGreaterThan(1)
  })

  it('shows the new limit after the server refused a creation', async () => {
    const { replies, user } = await open(PROJECTS, { [CREATE]: refusal(undefined, 409) })

    await user.click(addButton())
    await user.type(nameField(newForm()), 'Delta')
    await user.type(demoField(newForm()), 'https://example.com/delta')
    replies[QUOTA] = limitOf(3)
    await user.click(submit(newForm(), collection.create))

    await waitFor(() =>
      expect(addButton()).toHaveAccessibleDescription(labels.full('3 projets sur 3')),
    )
  })
})

describe('ProjectsPage form', () => {
  it('creates a project with only what was filled in', async () => {
    const created = project('dddddddddddddddd', 'Delta')
    const { calls, bodies, user } = await open(PROJECTS, { [CREATE]: json(created, 201) })

    await user.click(addButton())
    const form = newForm()
    expect(nameField(form)).toHaveFocus()
    await user.type(nameField(form), 'Delta')
    await user.type(demoField(form), '  https://example.com/delta ')
    await user.click(submit(form, collection.create))

    await waitFor(() => expect(editButton('Delta')).toHaveFocus())
    expect(writes(calls)).toEqual([CREATE])
    expect(bodies).toEqual([
      { source: 'link', name: 'Delta', demoUrl: 'https://example.com/delta' },
    ])
    expect(screen.getByText(collection.added('Delta'))).toBeInTheDocument()
    expect(titles()).toEqual(['Orbite', 'Atlas', 'Comete', 'Delta'])
  })

  it('sends every field', async () => {
    const created = project('dddddddddddddddd', 'Delta')
    const { bodies, user } = await open(PROJECTS, { [CREATE]: json(created, 201) })

    await user.click(addButton())
    const form = newForm()
    await user.type(nameField(form), 'Delta')
    await user.type(addressField(form), 'delta-2')
    await user.selectOptions(typeField(form), labels.types.webapp)
    await user.type(frenchField(form), 'Un jeu')
    await user.type(englishField(form), 'A game')
    await user.type(stackField(form), ' React {Enter}{Enter}C++')
    await user.type(contributorsField(form), 'Ada{Enter} Alan ')
    await user.type(demoField(form), 'https://example.com/delta')
    await user.type(repoField(form), 'https://github.com/ada/delta')
    await user.click(submit(form, collection.create))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(bodies).toEqual([
      {
        source: 'link',
        name: 'Delta',
        slug: 'delta-2',
        type: 'webapp',
        description: { fr: 'Un jeu', en: 'A game' },
        stack: ['React', 'C++'],
        contributors: ['Ada', 'Alan'],
        demoUrl: 'https://example.com/delta',
        repoUrl: 'https://github.com/ada/delta',
      },
    ])
  })

  it('sends only what changed, with the whole description and null for what is emptied', async () => {
    const stored = project('aaaaaaaaaaaaaaaa', 'Orbite', {
      type: 'game',
      description: { fr: 'Un jeu', en: 'A game' },
      repoUrl: 'https://github.com/ada/orbite',
    })
    const { bodies, user } = await open([stored], {
      [patchOf(stored.publicId)]: json({ ...stored, type: null }),
    })

    await user.click(editButton('Orbite'))
    const form = editForm('Orbite')
    expect(addressField(form)).toHaveValue('orbite')
    await user.selectOptions(typeField(form), labels.noType)
    await user.clear(englishField(form))
    await user.type(frenchField(form), ' de tir')
    await user.clear(repoField(form))
    await user.click(submit(form))

    await waitFor(() => expect(editButton('Orbite')).toHaveFocus())
    expect(bodies).toEqual([
      { type: null, description: { fr: 'Un jeu de tir' }, repoUrl: null },
    ])
    expect(screen.getByText(collection.saved('Orbite'))).toBeInTheDocument()
  })

  it('asks before leaving with a draft', async () => {
    const { address, user } = await open()

    await user.click(editButton('Orbite'))
    await user.type(nameField(editForm('Orbite')), ' II')
    await user.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(screen.getByRole('alertdialog', { name: leave.title })).toBeInTheDocument()
    expect(address()).toBe('/projects')
  })

  it.each([
    ['nothing', '', formTexts.addressErrors.empty],
    ['an incomplete address', 'example.org', formTexts.addressErrors.incomplete],
    ['an http address', 'http://example.org', formTexts.addressErrors.insecure],
    ['a password', 'https://ada:secret@example.org', formTexts.addressErrors.credentials],
    ['an address with a space', 'https://example.org/a b', labels.addressFormat],
    ['an upper-case scheme', 'HTTPS://example.org', labels.addressFormat],
    ['an address too long', `https://example.org/${'a'.repeat(481)}`, formTexts.tooLong(1)],
  ])('refuses %s as a demo, without a request', async (_, url, message) => {
    const { calls, user } = await open()

    await user.click(addButton())
    await user.type(nameField(newForm()), 'Delta')
    paste(demoField(newForm()), url)
    await user.click(submit(newForm(), collection.create))

    expect(demoField(newForm())).toHaveAttribute('aria-invalid', 'true')
    expect(demoField(newForm())).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(demoField(newForm())).toHaveFocus()
    expect(writes(calls)).toEqual([])
  })

  it('checks the other fields before sending', async () => {
    const { calls, user } = await open()

    await user.click(addButton())
    const form = newForm()
    paste(addressField(form), 'Mon Projet')
    paste(frenchField(form), 'a'.repeat(5001))
    paste(stackField(form), Array.from({ length: 21 }, (_, index) => `t${index}`).join('\n'))
    paste(contributorsField(form), 'a'.repeat(81))
    paste(repoField(form), 'http://example.org')
    await user.click(submit(form, collection.create))

    expect(nameField(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.nameRequired),
    )
    expect(addressField(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.slugFormat),
    )
    expect(frenchField(form)).toHaveAccessibleDescription(
      expect.stringContaining(formTexts.tooLong(1)),
    )
    expect(stackField(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.tooManyTechnologies(20, 21)),
    )
    expect(contributorsField(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.contributorTooLong('a'.repeat(81), 80)),
    )
    expect(repoField(form)).toHaveAccessibleDescription(
      expect.stringContaining(formTexts.addressErrors.insecure),
    )
    expect(writes(calls)).toEqual([])
  })

  it('requires the page address of a project that already has one', async () => {
    const { calls, user } = await open()

    await user.click(editButton('Orbite'))
    await user.clear(addressField(editForm('Orbite')))
    await user.click(submit(editForm('Orbite')))

    expect(addressField(editForm('Orbite'))).toHaveAccessibleDescription(
      expect.stringContaining(labels.slugRequired),
    )
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['static', 'demoUrl', null],
    ['link', 'demoUrl', formTexts.addressErrors.empty],
    ['github', 'repoUrl', formTexts.addressErrors.empty],
  ])('keeps the address a %s project needs', async (source, field, message) => {
    const stored = project('aaaaaaaaaaaaaaaa', 'Orbite', {
      source,
      repoUrl: 'https://github.com/ada/orbite',
    })
    const { bodies, user } = await open([stored], { [patchOf(stored.publicId)]: json(stored) })
    const target = () =>
      (field === 'demoUrl' ? demoField : repoField)(editForm('Orbite'))

    await user.click(editButton('Orbite'))
    await user.clear(target())
    await user.click(submit(editForm('Orbite')))

    if (message) {
      expect(target()).toHaveAccessibleDescription(expect.stringContaining(message))
      expect(bodies).toEqual([])
    } else {
      await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
      expect(bodies).toEqual([{ demoUrl: null }])
    }
  })

  it.each([
    ['name', nameField],
    ['slug', addressField],
    ['type', typeField],
    ['description', frenchField],
    ['stack', stackField],
    ['contributors', contributorsField],
    ['demoUrl', demoField],
    ['repoUrl', repoField],
  ])('shows a server refusal of %s on its field', async (field, control) => {
    const { user } = await open(PROJECTS, { [patchOf(ORBITE.publicId)]: refusal(field) })

    await user.click(editButton('Orbite'))
    const form = editForm('Orbite')
    await user.type(frenchField(form), 'Un jeu')
    await user.click(submit(form))

    await waitFor(() => expect(control(form)).toHaveAttribute('aria-invalid', 'true'))
    expect(control(form)).toHaveAccessibleDescription(expect.stringContaining(formTexts.refused))
    expect(control(form)).toHaveFocus()
    expect(frenchField(form)).toHaveValue('Un jeu')
  })

  it('puts a refused description on the only language that changed', async () => {
    const { user } = await open(PROJECTS, {
      [patchOf(ORBITE.publicId)]: refusal('description'),
    })

    await user.click(editButton('Orbite'))
    await user.type(englishField(editForm('Orbite')), 'A game')
    await user.click(submit(editForm('Orbite')))

    await waitFor(() =>
      expect(englishField(editForm('Orbite'))).toHaveAttribute('aria-invalid', 'true'),
    )
    expect(frenchField(editForm('Orbite'))).toHaveAttribute('aria-invalid', 'false')
  })

  it('says that another project already uses the address', async () => {
    const { user } = await open(PROJECTS, { [patchOf(ORBITE.publicId)]: refusal('slug', 409) })

    await user.click(editButton('Orbite'))
    paste(addressField(editForm('Orbite')), 'atlas')
    await user.click(submit(editForm('Orbite')))

    await waitFor(() =>
      expect(addressField(editForm('Orbite'))).toHaveAccessibleDescription(
        expect.stringContaining(labels.slugTaken),
      ),
    )
  })

  it('says it too when the address was left to come from the name', async () => {
    const { user } = await open(PROJECTS, { [CREATE]: refusal('slug', 409) })

    await user.click(addButton())
    await user.type(nameField(newForm()), 'Atlas')
    await user.type(demoField(newForm()), 'https://example.com/atlas')
    await user.click(submit(newForm(), collection.create))

    await waitFor(() =>
      expect(addressField(newForm())).toHaveAccessibleDescription(
        expect.stringContaining(labels.slugTaken),
      ),
    )
    expect(addressField(newForm())).toHaveFocus()
    expect(nameField(newForm())).toHaveValue('Atlas')
  })

  it('shows the full address of the page', async () => {
    const { user } = await open()

    await user.click(addButton())
    expect(addressField(newForm())).toHaveAccessibleDescription(
      expect.stringContaining(`${PORTFOLIO.url}/projects/…`),
    )
    await user.type(addressField(newForm()), 'delta')

    expect(addressField(newForm())).toHaveAccessibleDescription(
      expect.stringContaining(`${PORTFOLIO.url}/projects/delta`),
    )
  })

  it('warns that the old link of a published project will stop working', async () => {
    const { user } = await open()

    await user.click(editButton('Orbite'))
    expect(screen.queryByText(labels.oldLink)).not.toBeInTheDocument()
    await user.type(addressField(editForm('Orbite')), '-2')

    expect(screen.getByText(labels.oldLink)).toHaveAttribute('role', 'status')
    expect(addressField(editForm('Orbite'))).toHaveAccessibleDescription(
      expect.stringContaining(labels.oldLink),
    )
    paste(addressField(editForm('Orbite')), 'orbite')
    expect(screen.queryByText(labels.oldLink)).not.toBeInTheDocument()
  })

  it('does not warn about a hidden project, nor about a new one', async () => {
    const { user } = await open()

    await user.click(editButton('Atlas'))
    await user.type(addressField(editForm('Atlas')), '-2')
    await user.click(addButton())
    await user.type(addressField(newForm()), 'delta')

    expect(screen.queryByText(labels.oldLink)).not.toBeInTheDocument()
  })
})

describe('ProjectsPage publication and feature', () => {
  it.each([
    ['publication', published, { published: false }],
    ['feature', featured, { featured: false }],
  ])('saves the %s at once, keeping the focus', async (_, control, patch) => {
    const pending = deferred()
    const { calls, bodies, user } = await open(PROJECTS, {
      [patchOf(ORBITE.publicId)]: pending.reply,
    })

    await user.click(control('Orbite'))

    expect(control('Orbite')).not.toBeChecked()
    expect(control('Orbite')).toHaveAttribute('aria-disabled', 'true')
    expect(control('Orbite')).toHaveFocus()
    await user.click(control('Orbite'))
    expect(control('Orbite')).not.toBeChecked()

    await act(async () => pending.resolve(Response.json({ ...ORBITE, ...patch })))

    await waitFor(() => expect(control('Orbite')).not.toHaveAttribute('aria-disabled', 'true'))
    expect(control('Orbite')).not.toBeChecked()
    expect(writes(calls)).toEqual([patchOf(ORBITE.publicId)])
    expect(bodies).toEqual([patch])
  })

  it('accepts the other switch while one is being saved', async () => {
    const pending = deferred()
    const { replies, bodies, user } = await open(PROJECTS, {
      [patchOf(ORBITE.publicId)]: pending.reply,
    })

    await user.click(published('Orbite'))
    await user.click(featured('Orbite'))
    expect(published('Orbite')).not.toBeChecked()
    expect(featured('Orbite')).not.toBeChecked()
    replies[patchOf(ORBITE.publicId)] = json({ ...ORBITE, published: false, featured: false })
    await act(async () => pending.resolve(Response.json({ ...ORBITE, published: false })))

    await waitFor(() => expect(featured('Orbite')).not.toHaveAttribute('aria-disabled', 'true'))
    expect(published('Orbite')).not.toBeChecked()
    expect(featured('Orbite')).not.toBeChecked()
    expect(bodies).toEqual([{ published: false }, { featured: false }])
  })

  it.each([
    ['publication', published, labels.publishFailed],
    ['feature', featured, labels.featureFailed],
  ])('restores the %s and says why when it fails', async (_, control, message) => {
    const { user } = await open(PROJECTS, { [patchOf(ORBITE.publicId)]: status(500) })

    await user.click(control('Orbite'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      message('Orbite', texts.apiErrors.server),
    )
    expect(control('Orbite')).toBeChecked()
    expect(control('Orbite')).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('keeps a move waiting behind a publication that fails', async () => {
    const pending = deferred()
    const { calls, user } = await open(PROJECTS, {
      [patchOf(ORBITE.publicId)]: pending.reply,
      [ORDER]: json([ATLAS, ORBITE, COMETE]),
    })

    await user.click(published('Orbite'))
    await user.click(button(list.down, 'Orbite'))
    expect(titles()).toEqual(['Atlas', 'Orbite', 'Comete'])
    expect(published('Orbite')).not.toBeChecked()
    await act(async () => pending.resolve(new Response(null, { status: 500 })))

    await waitFor(() => expect(writes(calls)).toEqual([patchOf(ORBITE.publicId), ORDER]))
    expect(titles()).toEqual(['Atlas', 'Orbite', 'Comete'])
    expect(published('Orbite')).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent(
      labels.publishFailed('Orbite', texts.apiErrors.server),
    )
  })

  it('keeps a publication waiting behind a move that fails', async () => {
    const order = deferred()
    const patch = deferred()
    const { user } = await open(PROJECTS, {
      [ORDER]: order.reply,
      [patchOf(ORBITE.publicId)]: patch.reply,
    })

    await user.click(button(list.down, 'Orbite'))
    await user.click(published('Orbite'))
    await act(async () => order.resolve(new Response(null, { status: 500 })))

    expect(titles()).toEqual(['Orbite', 'Atlas', 'Comete'])
    expect(published('Orbite')).not.toBeChecked()
    await act(async () => patch.resolve(new Response(null, { status: 500 })))

    await waitFor(() => expect(published('Orbite')).toBeChecked())
  })

  it('refreshes the list when the project was already deleted', async () => {
    const { replies, user } = await open(PROJECTS, { [patchOf(ORBITE.publicId)]: status(404) })

    replies[READ] = json([ATLAS, COMETE])
    await user.click(published('Orbite'))

    await screen.findByText(collection.gone)
    expect(titles()).toEqual(['Atlas', 'Comete'])
  })
})

describe('ProjectsPage order and deletion', () => {
  it('saves a move made with the keyboard and announces it', async () => {
    const { calls, bodies, user } = await open(PROJECTS, {
      [ORDER]: json([ATLAS, ORBITE, COMETE]),
    })

    button(list.down, 'Orbite').focus()
    await user.keyboard('{Enter}')

    expect(button(list.down, 'Orbite')).toHaveFocus()
    expect(screen.getByText(list.moved('Orbite', 2, 3))).toBeInTheDocument()
    await waitFor(() => expect(writes(calls)).toEqual([ORDER]))
    expect(bodies).toEqual([
      { projects: [ATLAS.publicId, ORBITE.publicId, COMETE.publicId] },
    ])
    expect(titles()).toEqual(['Atlas', 'Orbite', 'Comete'])
  })

  it('restores the previous order and says why', async () => {
    const { user } = await open(PROJECTS, { [ORDER]: status(500) })

    await user.click(button(list.down, 'Orbite'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(texts.apiErrors.server),
    )
    expect(titles()).toEqual(['Orbite', 'Atlas', 'Comete'])
  })

  it('reloads a list that changed elsewhere', async () => {
    const { replies, user } = await open(PROJECTS, { [ORDER]: refusal('projects') })

    replies[READ] = json([COMETE, ORBITE])
    await user.click(button(list.down, 'Orbite'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(collection.stale),
    )
    expect(titles()).toEqual(['Comete', 'Orbite'])
  })

  it('confirms a deletion by naming the project', async () => {
    const { calls, user } = await open(PROJECTS, { [deleteOf(ORBITE.publicId)]: status(204) })

    await user.click(button(list.remove, 'Orbite'))
    const dialog = screen.getByRole('alertdialog', { name: collection.deleteTitle('Orbite') })
    expect(writes(calls)).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: list.remove }))

    await waitFor(() => expect(titles()).toEqual(['Atlas', 'Comete']))
    expect(writes(calls)).toEqual([deleteOf(ORBITE.publicId)])
  })
})

describe('ProjectsPage link to the page', () => {
  it('says that a suspended portfolio has no page', async () => {
    await open(PROJECTS, { [PORTFOLIO_CALL]: portfolioWith({ status: 'suspended' }) })

    expect(card('Orbite').getByText(labels.link.suspended)).toBeInTheDocument()
    expect(card('Atlas').getByText(labels.link.suspended)).toBeInTheDocument()
    expect(card('Orbite').queryByRole('link')).not.toBeInTheDocument()
  })

  it('says that a hidden project has no page, not even in the preview', async () => {
    await open(PROJECTS, { [PORTFOLIO_CALL]: portfolioWith({ status: 'published' }) })

    expect(card('Atlas').getByText(labels.link.hidden)).toBeInTheDocument()
    expect(card('Atlas').queryByRole('link')).not.toBeInTheDocument()
  })

  it('leads to the appearance page when the Projects page is hidden', async () => {
    const { address, user } = await open(PROJECTS, {
      [PORTFOLIO_CALL]: portfolioWith({
        status: 'published',
        config: { version: 1, pages: { projects: false } },
      }),
      'GET /api/templates': json([]),
      [PREVIEW]: status(500),
    })

    expect(card('Orbite').getByText(labels.link.pageHidden, { exact: false })).toBeInTheDocument()
    await user.click(card('Orbite').getByRole('link', { name: labels.link.appearance }))

    expect(address()).toBe('/appearance')
  })

  it('links a published portfolio to the public page', async () => {
    await open(PROJECTS, { [PORTFOLIO_CALL]: portfolioWith({ status: 'published' }) })

    const link = card('Orbite').getByRole('link', {
      name: list.action(labels.link.newTab(labels.link.open), 'Orbite'),
    })
    expect(link).toHaveAttribute('href', ORBITE.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
  })

  const previewButton = () => button(labels.link.preview, 'Orbite')
  async function openPastPanel() {
    const page = await open()
    await screen.findByTitle(texts.preview.frame)
    const before = page.calls.length
    return { ...page, later: () => page.calls.slice(before) }
  }
  const preview = json(
    { url: 'https://sites.example.test/_preview/token', expiresAt: '2027-01-01T00:00:00Z' },
    201,
  )

  it('opens the preview of a draft portfolio in a new tab, once', async () => {
    const pending = deferred()
    const { replies, later, bodies, user } = await openPastPanel()
    replies[PREVIEW] = pending.reply
    const { tab, openWindow } = stubTab()

    await user.click(previewButton())
    await user.click(previewButton())

    expect(openWindow).toHaveBeenCalledExactlyOnceWith('', '_blank')
    expect(tab.opener).toBeNull()
    expect(previewButton()).toHaveAttribute('aria-disabled', 'true')
    await act(async () => pending.resolve(await preview()))

    await waitFor(() =>
      expect(tab.location.replace).toHaveBeenCalledExactlyOnceWith(
        'https://sites.example.test/_preview/token/projects/orbite',
      ),
    )
    expect(later()).toEqual([PREVIEW])
    expect(bodies).toEqual([])
    expect(tab.close).not.toHaveBeenCalled()
  })

  it('says that the new tab was blocked, without creating a preview', async () => {
    const { later, user } = await openPastPanel()
    vi.spyOn(window, 'open').mockReturnValue(null)

    await user.click(previewButton())

    expect(screen.getByRole('alert')).toHaveTextContent(labels.link.blocked)
    expect(later()).toEqual([])
  })

  it('closes the tab and says why when the preview fails', async () => {
    const { replies, user } = await openPastPanel()
    replies[PREVIEW] = status(500)
    const { tab } = stubTab()

    await user.click(previewButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      labels.link.failed(texts.apiErrors.server),
    )
    expect(tab.close).toHaveBeenCalledOnce()
    expect(tab.location.replace).not.toHaveBeenCalled()

    replies[PREVIEW] = preview
    await user.click(previewButton())

    await waitFor(() => expect(tab.location.replace).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reads the portfolio again when the preview is not found', async () => {
    const { replies, user } = await openPastPanel()
    replies[PREVIEW] = status(404)
    stubTab()

    replies[PORTFOLIO_CALL] = portfolioWith({ status: 'suspended' })
    await user.click(previewButton())

    expect(await card('Orbite').findByText(labels.link.suspended)).toBeInTheDocument()
    expect(card('Orbite').getByRole('alert')).toHaveTextContent(
      labels.link.failed(texts.apiErrors.notFound),
    )
  })
})

describe('ProjectsPage preview', () => {
  const SITE = 'https://sites.example.test/_preview/draft'
  const frame = () => screen.findByTitle<HTMLIFrameElement>(texts.preview.frame)
  const currentFrame = () => screen.getByTitle(texts.preview.frame)

  it('shows the Projects page in phone width', async () => {
    await open()

    expect(await frame()).toHaveAttribute('src', `${SITE}/projects`)
    expect(
      screen.getByRole('button', { name: texts.preview.devices.mobile }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows the site root when the Projects page is hidden', async () => {
    await open(PROJECTS, {
      [PORTFOLIO_CALL]: portfolioWith({ config: { version: 1, pages: { projects: false } } }),
    })

    expect(await frame()).toHaveAttribute('src', SITE)
  })

  it('reloads after a saved change, not on a move the server has not answered', async () => {
    const pending = deferred()
    let previews = 0
    await open(PROJECTS, {
      [ORDER]: pending.reply,
      [patchOf(ORBITE.publicId)]: json({ ...ORBITE, published: false }),
      [PREVIEW]: () => {
        previews += 1
        const expiresAt = new Date(Date.now() + 900_000).toISOString()
        return json({ url: `${SITE}-${previews}`, expiresAt }, 201)()
      },
    })
    const first = await frame()
    expect(first).toHaveAttribute('src', `${SITE}-1/projects`)
    vi.useFakeTimers()
    const debounce = () => act(() => vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS))

    fireEvent.click(button(list.down, 'Orbite'))
    await debounce()

    expect(titles()).toEqual(['Atlas', 'Orbite', 'Comete'])
    expect(currentFrame()).toBe(first)
    expect(previews).toBe(1)

    await act(async () => pending.resolve(Response.json([ATLAS, ORBITE, COMETE])))
    await debounce()

    expect(currentFrame()).toHaveAttribute('src', `${SITE}-2/projects`)

    fireEvent.click(published('Orbite'))
    await debounce()

    expect(currentFrame()).toHaveAttribute('src', `${SITE}-3/projects`)
  })

  it('waits behind a button above the list on a narrow screen', async () => {
    vi.stubGlobal('innerWidth', 390)
    const { calls, user } = await open()
    const show = screen.getByRole('button', { name: texts.preview.show })
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

    expect(show.compareDocumentPosition(screen.getByRole('list'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(calls).not.toContain(PREVIEW)

    await user.click(show)

    expect(await frame()).toHaveAttribute('src', `${SITE}/projects`)
    expect(calls).toContain(PREVIEW)
  })
})
