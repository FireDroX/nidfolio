import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PathStep } from '#api/path-steps'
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
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const READ = 'GET /api/portfolio/path-steps'
const CREATE = 'POST /api/portfolio/path-steps'
const ORDER = 'PUT /api/portfolio/path-steps/order'
const patchOf = (id: number) => `PATCH /api/portfolio/path-steps/${id}`
const deleteOf = (id: number) => `DELETE /api/portfolio/path-steps/${id}`

const { path: labels, collection, list, form: formTexts, leave } = texts

const step = (id: number, title: string, changes: Partial<PathStep> = {}): PathStep => ({
  id,
  kind: 'education',
  title: { fr: title, en: null },
  place: 'Lyon',
  startedOn: '2025-09-01',
  endedOn: null,
  description: { fr: null, en: null },
  stack: [],
  ...changes,
})

const BUT = step(1, 'BUT')
const INTERNSHIP = step(2, 'Stage', {
  kind: 'experience',
  startedOn: '2025-11-01',
  endedOn: '2026-06-30',
})
const GOAL = step(3, 'Master', { kind: 'next', startedOn: '2027-09-01' })
const STEPS = [BUT, INTERNSHIP, GOAL]

const json =
  (body: unknown, code = 200): Reply =>
  () =>
    Response.json(body, { status: code })

const refusal = (field?: string) => json({ error: 'Refused by the server', field }, 400)

async function open(steps: PathStep[] = STEPS, replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [READ]: json(steps), ...replies })
  const app = renderApp('/path')
  await screen.findByRole('button', { name: labels.add })
  return { ...api, ...app, user: userEvent.setup() }
}

const addButton = () => screen.getByRole('button', { name: labels.add })
const button = (action: string, name: string) =>
  screen.getByRole('button', { name: list.action(action, name) })
const editButton = (name: string) => button(collection.edit, name)
const titles = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((node) => node.textContent)
    .filter((title) => title !== texts.preview.heading)
const newForm = () => within(screen.getByRole('form', { name: labels.newHeading }))
const editForm = (title: string) =>
  within(screen.getByRole('form', { name: labels.editHeading(title) }))

type Scope = ReturnType<typeof newForm>
const titleField = (scope: Scope) =>
  scope.getByLabelText<HTMLInputElement>(formTexts.french(labels.stepTitle))
const englishTitle = (scope: Scope) =>
  scope.getByLabelText<HTMLInputElement>(formTexts.optionalEnglish(labels.stepTitle))
const place = (scope: Scope) => scope.getByLabelText<HTMLInputElement>(labels.place)
const startedOn = (scope: Scope) => scope.getByLabelText<HTMLInputElement>(labels.startedOn)
const endedOn = (scope: Scope) => scope.getByLabelText<HTMLInputElement>(labels.endedOn)
const ongoing = (scope: Scope) =>
  scope.getByRole('checkbox', { name: labels.ongoing.education })
const stack = (scope: Scope) => scope.getByLabelText<HTMLTextAreaElement>(labels.stack)
const description = (scope: Scope) =>
  scope.getByLabelText<HTMLTextAreaElement>(formTexts.french(labels.description))
const submit = (scope: Scope, name = collection.save) => scope.getByRole('button', { name })

const paste = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })
const highlighted = () => [...document.querySelectorAll('[data-variant="mark"]')]
const goHome = () => userEvent.click(screen.getByRole('link', { name: texts.layout.home }))
const dialog = (name: string) =>
  screen.queryByRole('alertdialog', { name: collection.deleteTitle(name) })
const confirm = () =>
  within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove })

function beforeUnload() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PathPage loading', () => {
  it('is reached from the navigation, after the profile', async () => {
    stubApi({ [ME]: account, [READ]: json(STEPS) })
    const { address } = renderApp('/')
    const navigation = await screen.findByRole('navigation')
    expect(
      within(navigation)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      texts.layout.home,
      texts.layout.profile,
      texts.layout.path,
      texts.layout.skills,
      texts.layout.projects,
      texts.layout.appearance,
      texts.layout.account,
    ])

    await userEvent.click(screen.getByRole('link', { name: texts.layout.path }))

    await screen.findByRole('button', { name: labels.add })
    expect(address()).toBe('/path')
    expect(document.title).toContain(labels.title)
  })

  it('shows a loading status, then the steps with their period', async () => {
    const pending = deferred()
    stubApi({
      [ME]: account,
      [READ]: async () => (await pending.reply()).clone(),
    })
    renderApp('/path')
    expect(await screen.findByText(texts.common.loading)).toHaveAttribute('role', 'status')

    await act(async () =>
      pending.resolve(
        Response.json([
          ...STEPS,
          step(4, '', { title: { fr: null, en: 'English only' }, startedOn: null }),
          step(5, 'Job', { startedOn: '2026-08-01', endedOn: '2026-08-31' }),
          step(6, 'Old', { startedOn: null, endedOn: '2024-06-30' }),
        ]),
      ),
    )

    expect(titles()).toEqual(['BUT', 'Stage', 'Master', 'English only', 'Job', 'Old'])
    for (const text of [
      'Depuis septembre 2025',
      'Novembre 2025 – juin 2026',
      'Dès septembre 2027',
      'Août 2026',
      'Jusqu’à juin 2024',
      labels.kinds.experience,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
  })

  it('explains what to put in an empty list', async () => {
    await open([])

    expect(screen.getByText(labels.empty)).toBeInTheDocument()
    expect(screen.getByText(labels.example)).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it.each([
    ['a network failure', offline, texts.apiErrors.network],
    ['a server error', status(500), texts.apiErrors.server],
  ])('reports %s and retries', async (_, reply, message) => {
    const { replies } = stubApi({ [ME]: account, [READ]: reply })
    renderApp('/path')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    replies[READ] = json(STEPS)
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    await screen.findByRole('button', { name: labels.add })
  })

  it('reminds that a published portfolio changes at once', async () => {
    const { user } = await open(STEPS, {
      [PORTFOLIO_CALL]: () => Response.json({ ...PORTFOLIO, status: 'published' }),
    })

    await user.click(addButton())

    expect(submit(newForm(), collection.create)).toHaveAccessibleDescription(
      expect.stringContaining(texts.profile.published),
    )
  })
})

describe('PathPage form', () => {
  it('creates a step, then moves the focus to it and announces it', async () => {
    const created = step(4, 'Licence', { stack: ['C, C++', 'SQL'] })
    const { calls, bodies, user } = await open(STEPS, { [CREATE]: json(created, 201) })

    await user.click(addButton())
    const form = newForm()
    expect(form.getByRole('combobox', { name: labels.kind })).toHaveFocus()
    expect(ongoing(form)).not.toBeChecked()
    await user.type(titleField(form), 'Licence')
    await user.type(place(form), 'Lyon')
    paste(startedOn(form), '2025-09-01')
    await user.click(ongoing(form))
    expect(form.queryByLabelText(labels.endedOn)).not.toBeInTheDocument()
    await user.type(stack(form), '  C, C++ {Enter}{Enter}SQL{Enter}')
    await user.click(submit(form, collection.create))

    await waitFor(() => expect(editButton('Licence')).toHaveFocus())
    expect(writes(calls)).toEqual([CREATE])
    expect(bodies).toEqual([
      {
        kind: 'education',
        title: { fr: 'Licence' },
        place: 'Lyon',
        startedOn: '2025-09-01',
        stack: ['C, C++', 'SQL'],
      },
    ])
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByText(collection.added('Licence'))).toBeInTheDocument()
    expect(titles()).toEqual(['BUT', 'Stage', 'Master', 'Licence'])
    expect(beforeUnload()).toBe(false)
  })

  it('edits a step in place and sends only what changed', async () => {
    const saved = step(1, 'BUT Informatique', { title: { fr: 'BUT Informatique', en: 'BSc' } })
    const { calls, bodies, user } = await open(STEPS, { [patchOf(1)]: json(saved) })

    await user.click(editButton('BUT'))
    const form = editForm('BUT')
    expect(ongoing(form)).toBeChecked()
    await user.type(titleField(form), ' Informatique')
    await user.type(englishTitle(form), 'BSc')
    await user.click(submit(form))

    await waitFor(() => expect(editButton('BUT Informatique')).toHaveFocus())
    expect(writes(calls)).toEqual([patchOf(1)])
    expect(bodies).toEqual([{ title: { fr: 'BUT Informatique', en: 'BSc' } }])
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByText(collection.saved('BUT Informatique'))).toBeInTheDocument()
  })

  it('sends a description written on two lines in the default language', async () => {
    const written = 'Première ligne\nSeconde ligne'
    const { bodies, user } = await open(STEPS, {
      [patchOf(1)]: json({ ...BUT, description: { fr: written, en: null } }),
    })

    await user.click(editButton('BUT'))
    await user.type(description(editForm('BUT')), 'Première ligne{Enter}Seconde ligne')
    await user.click(submit(editForm('BUT')))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(bodies).toEqual([{ description: { fr: written } }])
  })

  it('keeps one draft per open editor and drops the one that is cancelled', async () => {
    const { calls, user } = await open()

    await user.click(editButton('BUT'))
    await user.click(editButton('Stage'))
    await user.type(place(editForm('BUT')), ' 1')
    await user.type(place(editForm('Stage')), ' 2')
    await user.click(submit(editForm('BUT'), collection.cancel))

    expect(editButton('BUT')).toHaveFocus()
    expect(place(editForm('Stage'))).toHaveValue('Lyon 2')
    await user.click(editButton('BUT'))
    expect(place(editForm('BUT'))).toHaveValue('Lyon')
    expect(writes(calls)).toEqual([])
  })

  it('gives the focus back to the add button when a new step is cancelled', async () => {
    const { user } = await open()

    await user.click(addButton())
    await user.type(place(newForm()), 'Lyon')
    await user.click(submit(newForm(), collection.cancel))

    expect(addButton()).toHaveFocus()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(beforeUnload()).toBe(false)
  })

  it('asks before leaving with a draft', async () => {
    const { address, user } = await open()
    await user.click(addButton())
    await user.type(place(newForm()), 'Lyon')

    await goHome()

    const asked = await screen.findByRole('alertdialog', { name: leave.title })
    await user.click(within(asked).getByRole('button', { name: leave.stay }))
    expect(address()).toBe('/path')
    expect(place(newForm())).toHaveValue('Lyon')
  })

  it('ends an ongoing step with a date, or reopens it', async () => {
    const { bodies, user } = await open(STEPS, {
      [patchOf(2)]: json({ ...INTERNSHIP, endedOn: null }),
    })

    await user.click(editButton('Stage'))
    expect(ongoing(editForm('Stage'))).not.toBeChecked()
    await user.click(ongoing(editForm('Stage')))
    await user.click(submit(editForm('Stage')))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(bodies).toEqual([{ endedOn: null }])
  })

  it('says that a goal has no end date', async () => {
    const { user } = await open()

    await user.click(editButton('Master'))

    expect(
      editForm('Master').getByRole('checkbox', { name: labels.ongoing.next }),
    ).toBeChecked()
  })

  it.each([
    ['ongoing without a start', '', true, '', startedOn, labels.startRequired('En cours')],
    ['a start without an end', '2025-09-01', false, '', endedOn, labels.endRequired('En cours')],
    ['an end before the start', '2025-09-01', false, '2025-08-31', endedOn, labels.endBeforeStart],
    ['a year before 1900', '1899-12-31', false, '2000-01-01', startedOn, labels.dateRefused],
    ['a year after 2099', '', false, '2100-01-01', endedOn, labels.dateRefused],
  ])('refuses %s before sending', async (_, start, isOngoing, end, field, message) => {
    const { calls, user } = await open()
    await user.click(addButton())
    const form = newForm()
    await user.type(titleField(form), 'Licence')
    await user.type(place(form), 'Lyon')

    paste(startedOn(form), start)
    paste(endedOn(form), end)
    if (isOngoing) {
      await user.click(ongoing(form))
    }
    await user.click(submit(form, collection.create))

    expect(field(form)).toHaveFocus()
    expect(field(form)).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['startedOn', startedOn],
    ['endedOn', endedOn],
  ])('refuses a half-typed %s', async (_, field) => {
    const { calls, user } = await open()
    await user.click(editButton('Stage'))
    Object.defineProperty(field(editForm('Stage')), 'validity', { value: { badInput: true } })

    await user.click(submit(editForm('Stage')))

    expect(field(editForm('Stage'))).toHaveAccessibleDescription(labels.dateIncomplete)
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['no date at all', ''],
    ['only an end date', '2026-06-30'],
  ])('accepts %s', async (_, end) => {
    const created = step(4, 'Licence', { startedOn: null, endedOn: end || null })
    const { calls, user } = await open(STEPS, { [CREATE]: json(created, 201) })
    await user.click(addButton())
    const form = newForm()
    await user.type(titleField(form), 'Licence')
    await user.type(place(form), 'Lyon')
    paste(endedOn(form), end)

    await user.click(submit(form, collection.create))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(writes(calls)).toEqual([CREATE])
  })

  it('requires a title in the default language and a place, and counts code points', async () => {
    const { calls, user } = await open()
    await user.click(addButton())
    const form = newForm()
    await user.type(englishTitle(form), 'Degree')

    await user.click(submit(form, collection.create))

    expect(titleField(form)).toHaveFocus()
    expect(titleField(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.titleRequired),
    )
    expect(place(form)).toHaveAccessibleDescription(
      expect.stringContaining(labels.placeRequired),
    )
    paste(titleField(form), '😀'.repeat(120))
    expect(titleField(form)).not.toBeInvalid()
    paste(titleField(form), '😀'.repeat(121))
    expect(titleField(form)).toHaveAccessibleDescription(
      expect.stringContaining(formTexts.tooLong(1)),
    )
    expect(writes(calls)).toEqual([])
  })

  it('edits a step that has no title in the default language without asking for one', async () => {
    const legacy = step(1, '', { title: { fr: null, en: 'Degree' } })
    const { bodies, user } = await open([legacy], { [patchOf(1)]: json(legacy) })

    await user.click(editButton('Degree'))
    await user.type(place(editForm('Degree')), ' 3')
    await user.click(submit(editForm('Degree')))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(bodies).toEqual([{ place: 'Lyon 3' }])
  })

  it.each([
    [
      Array.from({ length: 21 }, (_, index) => `T${index}`).join('\n'),
      labels.tooManyTechnologies(20, 21),
    ],
    [`React\n${'x'.repeat(41)}`, labels.technologyTooLong('x'.repeat(41), 40)],
  ])('refuses the technologies %#', async (value, message) => {
    const { calls, user } = await open()
    await user.click(editButton('BUT'))
    paste(stack(editForm('BUT')), value)

    await user.click(submit(editForm('BUT')))

    expect(stack(editForm('BUT'))).toHaveFocus()
    expect(stack(editForm('BUT'))).toHaveAccessibleDescription(expect.stringContaining(message))
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['endedOn', endedOn, labels.endBeforeStart],
    ['startedOn', startedOn, labels.dateRefused],
    ['place', place, formTexts.refused],
    ['stack', stack, formTexts.refused],
    ['title', titleField, formTexts.refused],
  ])('puts a server error on %s and keeps what was typed', async (name, field, message) => {
    const { user } = await open(STEPS, { [patchOf(2)]: refusal(name) })
    await user.click(editButton('Stage'))
    await user.type(titleField(editForm('Stage')), ' 2')

    await user.click(submit(editForm('Stage')))

    await screen.findByText(message)
    expect(field(editForm('Stage'))).toBeInvalid()
    expect(field(editForm('Stage'))).toHaveFocus()
    expect(titleField(editForm('Stage'))).toHaveValue('Stage 2')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows on the start a stored end date that an ongoing step cannot see', async () => {
    const message = labels.storedEndBeforeStart(labels.ongoing.education)
    const { bodies, replies, user } = await open(STEPS, { [patchOf(1)]: refusal('endedOn') })
    await user.click(editButton('BUT'))
    paste(startedOn(editForm('BUT')), '2026-06-01')

    await user.click(submit(editForm('BUT')))

    await screen.findByText(message)
    expect(startedOn(editForm('BUT'))).toHaveFocus()
    expect(startedOn(editForm('BUT'))).toHaveAccessibleDescription(message)
    expect(startedOn(editForm('BUT'))).toHaveValue('2026-06-01')
    expect(ongoing(editForm('BUT'))).toBeChecked()

    replies[patchOf(1)] = json({ ...BUT, startedOn: '2026-06-01', endedOn: '2026-12-31' })
    await user.click(ongoing(editForm('BUT')))
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    paste(endedOn(editForm('BUT')), '2026-12-31')
    await user.click(submit(editForm('BUT')))

    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
    expect(bodies).toEqual([
      { startedOn: '2026-06-01' },
      { startedOn: '2026-06-01', endedOn: '2026-12-31' },
    ])
  })

  it('puts a refused title on the only language that was sent', async () => {
    const { user } = await open(STEPS, { [patchOf(1)]: refusal('title') })
    await user.click(editButton('BUT'))
    await user.type(englishTitle(editForm('BUT')), 'Degree')

    await user.click(submit(editForm('BUT')))

    await screen.findByText(formTexts.refused)
    expect(englishTitle(editForm('BUT'))).toBeInvalid()
    expect(titleField(editForm('BUT'))).not.toBeInvalid()
  })

  it('keeps what was typed after a failure, and locks the fields while saving', async () => {
    const pending = deferred()
    const { user } = await open(STEPS, { [patchOf(1)]: pending.reply })
    await user.click(editButton('BUT'))
    await user.type(place(editForm('BUT')), ' 3')
    await user.click(submit(editForm('BUT')))

    await user.type(place(editForm('BUT')), 'x')
    await user.click(submit(editForm('BUT'), collection.cancel))
    expect(place(editForm('BUT'))).toHaveValue('Lyon 3')

    await act(async () => pending.resolve(new Response(null, { status: 500 })))

    expect(editForm('BUT').getByRole('alert')).toHaveTextContent(
      `${formTexts.notSaved} ${texts.apiErrors.server}`,
    )
    expect(place(editForm('BUT'))).toHaveValue('Lyon 3')
  })
})

describe('PathPage limit', () => {
  const full = Array.from({ length: 30 }, (_, index) => step(index + 1, `Étape ${index + 1}`))

  it('does not open a new step when the list is full', async () => {
    const { user } = await open(full)

    await user.click(addButton())

    expect(addButton()).toHaveAttribute('aria-disabled', 'true')
    expect(addButton()).toHaveAccessibleDescription(labels.max(30))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  async function fill(reload: PathStep[]) {
    const view = await open(full.slice(1), { [CREATE]: refusal() })
    await view.user.click(addButton())
    await view.user.type(titleField(newForm()), 'Licence')
    await view.user.type(place(newForm()), 'Lyon')
    view.replies[READ] = json(reload)
    await view.user.click(submit(newForm(), collection.create))
    return view
  }

  it('says that the server limit is reached and keeps the input', async () => {
    await fill(full)

    expect(await screen.findByRole('alert')).toHaveTextContent(labels.limitReached(30))
    expect(titleField(newForm())).toHaveValue('Licence')
    expect(titles()).toContain('Étape 1')
  })

  it('reports an ordinary failure when the list is not full', async () => {
    await fill(full.slice(1))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${formTexts.notSaved} ${texts.apiErrors.unexpected}`,
    )
    expect(titleField(newForm())).toHaveValue('Licence')
  })
})

describe('PathPage deletion', () => {
  it('asks for confirmation, naming the step, and can be cancelled', async () => {
    const { calls, user } = await open()

    await user.click(button(list.remove, 'Stage'))
    expect(dialog('Stage')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: collection.cancel }))

    await waitFor(() => expect(button(list.remove, 'Stage')).toHaveFocus())
    expect(dialog('Stage')).not.toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['the next one', 2, 'Stage', 'Master'],
    ['the previous one', 3, 'Master', 'Stage'],
  ])('deletes and moves the focus to %s', async (_, id, name, neighbour) => {
    const { calls, user } = await open(STEPS, { [deleteOf(id)]: status(204) })

    await user.click(button(list.remove, name))
    await user.click(confirm())

    await waitFor(() => expect(button(list.remove, neighbour)).toHaveFocus())
    expect(writes(calls)).toEqual([deleteOf(id)])
    expect(titles()).not.toContain(name)
    expect(screen.getByText(list.removed(name, 2))).toBeInTheDocument()
  })

  it('moves the focus to the add button after the last step', async () => {
    const { user } = await open([BUT], { [deleteOf(1)]: status(204) })

    await user.click(button(list.remove, 'BUT'))
    await user.click(confirm())

    await waitFor(() => expect(addButton()).toHaveFocus())
    expect(screen.getByText(labels.empty)).toBeInTheDocument()
  })

  it('refreshes the list when the step was already deleted', async () => {
    const { replies, user } = await open(STEPS, { [deleteOf(2)]: status(404) })
    replies[READ] = json([BUT, GOAL])

    await user.click(button(list.remove, 'Stage'))
    await user.click(confirm())

    expect(await screen.findByText(collection.gone)).toHaveAttribute('role', 'status')
    expect(titles()).toEqual(['BUT', 'Master'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await waitFor(() => expect(button(list.remove, 'Master')).toHaveFocus())
  })

  it('keeps the step and closes the dialog when the deletion fails', async () => {
    const { user } = await open(STEPS, { [deleteOf(2)]: status(500) })

    await user.click(button(list.remove, 'Stage'))
    await user.click(confirm())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.removeFailed('Stage', texts.apiErrors.server),
    )
    expect(dialog('Stage')).not.toBeInTheDocument()
    expect(titles()).toContain('Stage')
    await waitFor(() => expect(button(list.remove, 'Stage')).toHaveFocus())
  })

  it('can be left while the deletion is running, and sends it once', async () => {
    const pending = deferred()
    const { calls, user } = await open(STEPS, { [deleteOf(2)]: pending.reply })

    await user.click(button(list.remove, 'Stage'))
    await user.click(confirm())
    await user.click(confirm())
    expect(confirm()).toHaveAttribute('aria-disabled', 'true')
    await user.click(screen.getByRole('button', { name: collection.cancel }))
    expect(dialog('Stage')).not.toBeInTheDocument()

    await act(async () => pending.resolve(new Response(null, { status: 204 })))

    expect(titles()).toEqual(['BUT', 'Master'])
    expect(writes(calls)).toEqual([deleteOf(2)])
  })

  it('closes the editor of a step that vanished while saving', async () => {
    const { replies, user } = await open(STEPS, { [patchOf(2)]: status(404) })
    await user.click(editButton('BUT'))
    await user.type(place(editForm('BUT')), ' draft')
    await user.click(editButton('Stage'))
    await user.type(place(editForm('Stage')), ' 2')
    replies[READ] = json([BUT, GOAL])

    await user.click(submit(editForm('Stage')))

    expect(await screen.findByText(collection.gone)).toBeInTheDocument()
    expect(screen.getAllByRole('form')).toHaveLength(1)
    expect(place(editForm('BUT'))).toHaveValue('Lyon draft')
    expect(addButton()).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('PathPage order', () => {
  const reordered = (...ids: number[]) => json(ids.map((id) => STEPS[id - 1]))

  it('saves a move made with the keyboard, keeping the focus and announcing it', async () => {
    const { bodies, user } = await open(STEPS, { [ORDER]: reordered(2, 1, 3) })
    expect(button(list.up, 'BUT')).toHaveAttribute('aria-disabled', 'true')

    button(list.down, 'BUT').focus()
    await user.keyboard('{Enter}')

    expect(titles()).toEqual(['Stage', 'BUT', 'Master'])
    expect(button(list.down, 'BUT')).toHaveFocus()
    expect(screen.getByText(list.moved('BUT', 2, 3)).parentElement).toHaveAttribute('role', 'status')
    expect(bodies).toEqual([{ pathSteps: [2, 1, 3] }])
  })

  it('moves the focus to the other button at the end of the list', async () => {
    const { user } = await open(STEPS, { [ORDER]: reordered(1, 3, 2) })

    await user.click(button(list.down, 'Stage'))

    expect(button(list.up, 'Stage')).toHaveFocus()
  })

  it('ignores a move past the end', async () => {
    const { calls, user } = await open()

    await user.click(button(list.up, 'BUT'))

    expect(writes(calls)).toEqual([])
  })

  it('restores the previous order and says why', async () => {
    const { user } = await open(STEPS, { [ORDER]: offline })

    await user.click(button(list.down, 'BUT'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(texts.apiErrors.network),
    )
    expect(titles()).toEqual(['BUT', 'Stage', 'Master'])
    expect(button(list.down, 'BUT')).toHaveFocus()
  })

  it('drops the announcement of a rolled back move and announces a retry again', async () => {
    const pending = deferred()
    const { replies, user } = await open(STEPS, { [ORDER]: pending.reply })
    await user.click(button(list.down, 'BUT'))
    expect(screen.getByText(list.moved('BUT', 2, 3)).parentElement).toHaveAttribute('role', 'status')

    await act(async () => pending.resolve(new Response(null, { status: 500 })))

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(list.moved('BUT', 2, 3))).not.toBeInTheDocument()

    replies[ORDER] = reordered(2, 1, 3)
    await user.click(button(list.down, 'BUT'))

    expect(screen.getByText(list.moved('BUT', 2, 3)).parentElement).toHaveAttribute('role', 'status')
  })

  it('keeps the announcement of a move made while the list reloads', async () => {
    const reload = deferred()
    const { replies, user } = await open(STEPS, { [ORDER]: refusal('pathSteps') })
    replies[READ] = reload.reply
    await user.click(button(list.down, 'BUT'))

    replies[ORDER] = reordered(1, 3, 2)
    await user.click(button(list.down, 'Stage'))
    await act(async () => reload.resolve(Response.json(STEPS)))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(list.moved('Stage', 3, 3)).parentElement).toHaveAttribute('role', 'status')
  })

  it('sends only the latest order after quick moves', async () => {
    const pending = deferred()
    const { bodies, replies, user } = await open(STEPS, { [ORDER]: pending.reply })

    await user.click(button(list.down, 'BUT'))
    await user.click(button(list.down, 'BUT'))
    await user.click(button(list.up, 'Master'))
    expect(bodies).toEqual([{ pathSteps: [2, 1, 3] }])

    replies[ORDER] = reordered(3, 2, 1)
    await act(async () => pending.resolve(Response.json([INTERNSHIP, BUT, GOAL])))

    expect(bodies).toEqual([{ pathSteps: [2, 1, 3] }, { pathSteps: [3, 2, 1] }])
    expect(titles()).toEqual(['Master', 'Stage', 'BUT'])
  })

  it('goes back to the last confirmed order when a later one fails', async () => {
    const pending = deferred()
    const { replies, user } = await open(STEPS, { [ORDER]: pending.reply })
    await user.click(button(list.down, 'BUT'))
    await user.click(button(list.down, 'BUT'))

    replies[ORDER] = status(500)
    await act(async () => pending.resolve(Response.json([INTERNSHIP, BUT, GOAL])))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(titles()).toEqual(['Stage', 'BUT', 'Master'])
  })

  it('reloads a list that changed elsewhere and says so', async () => {
    const { replies, user } = await open(STEPS, { [ORDER]: refusal('pathSteps') })
    await user.click(editButton('BUT'))
    await user.type(place(editForm('BUT')), ' draft')
    replies[READ] = json([BUT, GOAL])

    await user.click(button(list.down, 'BUT'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(collection.stale),
    )
    expect(titles()).toEqual(['BUT', 'Master'])
    expect(place(editForm('BUT'))).toHaveValue('Lyon draft')
  })

  it('waits for a running deletion before sending an order', async () => {
    const pending = deferred()
    const { calls, bodies, user } = await open(STEPS, {
      [deleteOf(3)]: pending.reply,
      [ORDER]: reordered(2, 1),
    })
    await user.click(button(list.remove, 'Master'))
    await user.click(confirm())
    await user.click(screen.getByRole('button', { name: collection.cancel }))

    await user.click(button(list.down, 'BUT'))
    expect(writes(calls)).toEqual([deleteOf(3)])

    await act(async () => pending.resolve(new Response(null, { status: 204 })))

    expect(writes(calls)).toEqual([deleteOf(3), ORDER])
    expect(bodies).toEqual([{ pathSteps: [2, 1] }])
  })
})

describe('PathPage highlighted action', () => {
  it('is the add button of an empty list, then the save button of the new step', async () => {
    const { user } = await open([])
    expect(highlighted()).toEqual([addButton()])

    await user.click(addButton())

    expect(highlighted()).toEqual([submit(newForm(), collection.create)])
  })

  it('is the save button of the last editor opened, or of the new step', async () => {
    const { user } = await open()
    expect(highlighted()).toEqual([])

    await user.click(editButton('BUT'))
    await user.click(editButton('Stage'))
    expect(highlighted()).toEqual([submit(editForm('Stage'))])

    await user.click(addButton())
    expect(highlighted()).toEqual([submit(newForm(), collection.create)])

    await user.click(submit(newForm(), collection.cancel))
    await user.click(submit(editForm('Stage'), collection.cancel))
    expect(highlighted()).toEqual([submit(editForm('BUT'))])
  })
})

describe('PathPage list', () => {
  it('names the arrows after their step', async () => {
    await open()

    const up = button(list.up, 'Stage')

    expect(up).toHaveAttribute('title', list.up)
    expect(up.textContent).toBe('')
    expect(button(list.down, 'Stage')).toHaveAttribute('title', list.down)
  })

  it('shows the start of the description, in the default language when there is one', async () => {
    await open([
      step(1, 'BUT', { description: { fr: 'En français', en: 'In English' } }),
      step(2, 'Stage', { description: { fr: null, en: 'Only English' } }),
    ])

    expect(screen.getByText('En français')).toBeInTheDocument()
    expect(screen.queryByText('In English')).not.toBeInTheDocument()
    expect(screen.getByText('Only English')).toBeInTheDocument()
  })
})

describe('PathPage next step', () => {
  const OWN_HEADLINE = { ...PORTFOLIO, headline: { fr: 'Développeuse' } }
  const SKILLS_CALL = 'GET /api/portfolio/skills'
  const anyNextLink = () => screen.queryByRole('link', { name: texts.nextStep.home })

  function tracked(reply: () => Response) {
    const reads: Promise<unknown>[] = []
    return {
      reply: () => {
        const response = reply()
        const json = response.json.bind(response)
        response.json = () => {
          const read = json()
          reads.push(read)
          return read
        }
        return response
      },
      settle: async () => {
        await waitFor(() => expect(reads.length).toBeGreaterThan(0))
        await act(async () => {
          await Promise.all(reads)
        })
      },
    }
  }

  async function createStep(steps: PathStep[], replies: Record<string, Reply> = {}) {
    const created = step(4, 'Licence')
    const view = await open(steps, {
      [PORTFOLIO_CALL]: json(OWN_HEADLINE),
      [CREATE]: json(created, 201),
      ...replies,
    })
    await view.user.click(addButton())
    await view.user.type(titleField(newForm()), 'Licence')
    await view.user.type(place(newForm()), 'Lyon')
    view.replies[READ] = json([...steps, created])
    await view.user.click(submit(newForm(), collection.create))
    await waitFor(() => expect(editButton('Licence')).toHaveFocus())
    return view
  }

  it('leads on after the first step', async () => {
    await createStep([])

    const link = await screen.findByRole('link', {
      name: texts.nextStep.next(texts.home.stepNames.skills),
    })
    expect(link).toHaveAttribute('href', '/skills')
    expect(link).toHaveAttribute('data-variant', 'outline')
    expect(anyNextLink()).toHaveAttribute('href', '/')
  })

  it('says nothing when the list was not empty', async () => {
    const { calls } = await createStep(STEPS)

    expect(calls).not.toContain(SKILLS_CALL)
    expect(anyNextLink()).not.toBeInTheDocument()
  })

  it('says nothing when the content cannot be counted', async () => {
    const skills = tracked(() => Response.json({}, { status: 503 }))
    await createStep([], { [SKILLS_CALL]: skills.reply })

    await skills.settle()

    expect(anyNextLink()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says nothing for a suspended portfolio', async () => {
    const projects = tracked(() => Response.json([]))
    await createStep([], {
      [PORTFOLIO_CALL]: json({ ...OWN_HEADLINE, status: 'suspended' }),
      'GET /api/portfolio/projects': projects.reply,
    })

    await projects.settle()

    expect(anyNextLink()).not.toBeInTheDocument()
  })
})
