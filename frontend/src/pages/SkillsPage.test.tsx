import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Skill } from '#api/skills'
import { account, deferred, offline, status, stubApi, writes, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const READ = 'GET /api/portfolio/skills'
const CREATE = 'POST /api/portfolio/skills'
const ORDER = 'PUT /api/portfolio/skills/order'
const patchOf = (id: number) => `PATCH /api/portfolio/skills/${id}`
const deleteOf = (id: number) => `DELETE /api/portfolio/skills/${id}`

const { skills: labels, collection, list, form: formTexts, leave } = texts

const TS: Skill = { id: 1, category: 'Langages', name: 'TypeScript' }
const REACT: Skill = { id: 2, category: 'Frontend', name: 'React' }
const PHP: Skill = { id: 3, category: 'Langages', name: 'PHP' }
const SKILLS = [TS, REACT, PHP]

const json =
  (body: unknown, code = 200): Reply =>
  () =>
    Response.json(body, { status: code })

const refusal = (field?: string, code = 400) =>
  json({ error: 'Refused by the server', field }, code)

async function open(skills: Skill[] = SKILLS, replies: Record<string, Reply> = {}) {
  const api = stubApi({ [ME]: account, [READ]: json(skills), ...replies })
  const app = renderApp('/skills')
  await screen.findByRole('button', { name: labels.add })
  return { ...api, ...app, user: userEvent.setup() }
}

const addButton = () => screen.getByRole('button', { name: labels.add })
const button = (action: string, name: string) =>
  screen.getByRole('button', { name: list.action(action, name) })
const categoryButton = (action: string, name: string) => button(action, collection.group(name))
const categories = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((node) => node.textContent)
    .filter((title) => title !== texts.preview.heading)
const namesIn = (category: string) =>
  within(screen.getByRole('list', { name: category }))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('p')?.textContent)
const newForm = () => within(screen.getByRole('form', { name: labels.newHeading }))
const editForm = (name: string) =>
  within(screen.getByRole('form', { name: labels.editHeading(name) }))

type Scope = ReturnType<typeof newForm>
const category = (scope: Scope) => scope.getByLabelText<HTMLInputElement>(labels.category)
const nameField = (scope: Scope) => scope.getByLabelText<HTMLInputElement>(labels.name)
const submit = (scope: Scope, name = collection.save) => scope.getByRole('button', { name })
const confirm = () =>
  within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove })
const highlighted = () => [...document.querySelectorAll('[data-variant="mark"]')]
const paste = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SkillsPage loading', () => {
  it('groups the skills by category, in order of first appearance', async () => {
    await open()

    expect(document.title).toContain(labels.title)
    expect(categories()).toEqual(['Langages', 'Frontend'])
    expect(namesIn('Langages')).toEqual(['TypeScript', 'PHP'])
    expect(namesIn('Frontend')).toEqual(['React'])
  })

  it('explains what to put in an empty list', async () => {
    await open([])

    expect(screen.getByText(labels.empty)).toBeInTheDocument()
    expect(screen.getByText(labels.example)).toBeInTheDocument()
  })

  it('reports a failure and retries', async () => {
    const { replies } = stubApi({ [ME]: account, [READ]: offline })
    renderApp('/skills')

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
    replies[READ] = json(SKILLS)
    await userEvent.click(screen.getByRole('button', { name: texts.common.retry }))

    await screen.findByRole('button', { name: labels.add })
  })
})

describe('SkillsPage form', () => {
  it('creates a skill, suggesting the existing categories', async () => {
    const created = { id: 4, category: 'Frontend', name: 'Vue' }
    const { calls, bodies, user } = await open(SKILLS, { [CREATE]: json(created, 201) })

    await user.click(addButton())
    expect(category(newForm())).toHaveFocus()
    const options = document.getElementById(category(newForm()).getAttribute('list')!)
    expect([...options!.querySelectorAll('option')].map((option) => option.value)).toEqual([
      'Langages',
      'Frontend',
    ])
    await user.type(category(newForm()), 'Frontend')
    await user.type(nameField(newForm()), 'Vue')
    await user.click(submit(newForm(), collection.create))

    await waitFor(() => expect(button(collection.edit, 'Vue')).toHaveFocus())
    expect(writes(calls)).toEqual([CREATE])
    expect(bodies).toEqual([{ category: 'Frontend', name: 'Vue' }])
    expect(namesIn('Frontend')).toEqual(['React', 'Vue'])
    expect(screen.getByText(collection.added('Vue'))).toBeInTheDocument()
  })

  it('requires both fields within their limits', async () => {
    const { calls, user } = await open()
    await user.click(addButton())

    await user.click(submit(newForm(), collection.create))

    expect(category(newForm())).toHaveFocus()
    expect(screen.getByText(labels.categoryRequired)).toBeInTheDocument()
    expect(screen.getByText(labels.nameRequired)).toBeInTheDocument()
    paste(category(newForm()), 'x'.repeat(41))
    paste(nameField(newForm()), 'x'.repeat(31))
    expect(category(newForm())).toBeInvalid()
    expect(nameField(newForm())).toBeInvalid()
    expect(writes(calls)).toEqual([])
  })

  it('refuses a duplicate before sending, whatever the case and the accents', async () => {
    const { calls, user } = await open()
    await user.click(addButton())
    await user.type(category(newForm()), 'langages')
    await user.type(nameField(newForm()), 'Typéscript')

    await user.click(submit(newForm(), collection.create))

    expect(nameField(newForm())).toHaveFocus()
    expect(nameField(newForm())).toHaveAccessibleDescription(
      expect.stringContaining(labels.duplicate),
    )
    expect(nameField(newForm())).toHaveValue('Typéscript')
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['name', 409, nameField, labels.duplicate],
    ['name', 400, nameField, formTexts.refused],
    ['category', 400, category, formTexts.refused],
  ])('puts a server refusal of %s (%i) on its field', async (field, code, control, message) => {
    const { user } = await open(SKILLS, { [CREATE]: refusal(field, code) })
    await user.click(addButton())
    await user.type(category(newForm()), 'Outils')
    await user.type(nameField(newForm()), 'Git')

    await user.click(submit(newForm(), collection.create))

    await screen.findByText(message)
    expect(control(newForm())).toHaveFocus()
    expect(control(newForm())).toBeInvalid()
    expect(nameField(newForm())).toHaveValue('Git')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('edits a skill, sending only what changed, even to another category', async () => {
    const saved = { ...PHP, category: 'Backend' }
    const { bodies, user } = await open(SKILLS, { [patchOf(3)]: json(saved) })

    await user.click(button(collection.edit, 'PHP'))
    await user.clear(category(editForm('PHP')))
    await user.type(category(editForm('PHP')), 'Backend')
    await user.click(submit(editForm('PHP')))

    await waitFor(() => expect(button(collection.edit, 'PHP')).toHaveFocus())
    expect(bodies).toEqual([{ category: 'Backend' }])
    expect(categories()).toEqual(['Langages', 'Frontend', 'Backend'])
    expect(screen.getByText(collection.saved('PHP'))).toBeInTheDocument()
  })

  it('shows and announces again a confirmation with the same text', async () => {
    const { replies, user } = await open()
    const moveTo = async (name: string) => {
      replies[patchOf(3)] = json({ ...PHP, category: name })
      await user.click(button(collection.edit, 'PHP'))
      await user.clear(category(editForm('PHP')))
      await user.type(category(editForm('PHP')), name)
      await user.click(submit(editForm('PHP')))
      await waitFor(() => expect(button(collection.edit, 'PHP')).toHaveFocus())
      return screen.getByText(collection.saved('PHP'))
    }
    const first = await moveTo('Backend')

    const second = await moveTo('Outils')

    expect(second).not.toBe(first)
    expect(second.parentElement).toHaveAttribute('role', 'status')
  })

  it('drops the draft on cancel', async () => {
    const { calls, user } = await open()
    await user.click(button(collection.edit, 'PHP'))
    await user.type(nameField(editForm('PHP')), ' 8')

    await user.click(submit(editForm('PHP'), collection.cancel))

    expect(button(collection.edit, 'PHP')).toHaveFocus()
    expect(namesIn('Langages')).toEqual(['TypeScript', 'PHP'])
    expect(writes(calls)).toEqual([])
  })

  it('asks before leaving with a draft', async () => {
    const { user } = await open()
    await user.click(button(collection.edit, 'PHP'))
    await user.type(nameField(editForm('PHP')), ' 8')

    await user.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(await screen.findByRole('alertdialog', { name: leave.title })).toBeInTheDocument()
  })

  it('closes the editor of a skill deleted elsewhere', async () => {
    const { replies, user } = await open(SKILLS, { [patchOf(3)]: status(404) })
    await user.click(button(collection.edit, 'PHP'))
    await user.type(nameField(editForm('PHP')), ' 8')
    replies[READ] = json([TS, REACT])

    await user.click(submit(editForm('PHP')))

    expect(await screen.findByText(collection.gone)).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(namesIn('Langages')).toEqual(['TypeScript'])
  })
})

describe('SkillsPage limit', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      category: 'Langages',
      name: `L${index + 1}`,
    }))

  it('does not open a new skill when the list is full', async () => {
    const { user } = await open(many(100))

    await user.click(addButton())

    expect(addButton()).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText(labels.max(100))).toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('says that the server limit is reached and keeps the input', async () => {
    const { replies, user } = await open(many(99), { [CREATE]: refusal() })
    await user.click(addButton())
    await user.type(category(newForm()), 'Outils')
    await user.type(nameField(newForm()), 'Git')
    replies[READ] = json(many(100))

    await user.click(submit(newForm(), collection.create))

    expect(await screen.findByRole('alert')).toHaveTextContent(labels.limitReached(100))
    expect(nameField(newForm())).toHaveValue('Git')
  })
})

describe('SkillsPage deletion', () => {
  it('can be cancelled, then confirmed', async () => {
    const { calls, user } = await open(SKILLS, { [deleteOf(1)]: status(204) })

    await user.click(button(list.remove, 'TypeScript'))
    expect(
      screen.getByRole('alertdialog', { name: collection.deleteTitle('TypeScript') }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: collection.cancel }))
    await waitFor(() => expect(button(list.remove, 'TypeScript')).toHaveFocus())
    expect(writes(calls)).toEqual([])

    await user.click(button(list.remove, 'TypeScript'))
    await user.click(confirm())

    await waitFor(() => expect(button(list.remove, 'PHP')).toHaveFocus())
    expect(writes(calls)).toEqual([deleteOf(1)])
    expect(namesIn('Langages')).toEqual(['PHP'])
  })

  it('refreshes the list when the skill was already deleted', async () => {
    const { replies, user } = await open(SKILLS, { [deleteOf(2)]: status(404) })
    replies[READ] = json([TS, PHP])

    await user.click(button(list.remove, 'React'))
    await user.click(confirm())

    expect(await screen.findByText(collection.gone)).toBeInTheDocument()
    expect(categories()).toEqual(['Langages'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('SkillsPage order', () => {
  it('moves a skill within its category and sends the groups end to end', async () => {
    const { bodies, user } = await open(SKILLS, { [ORDER]: json([PHP, TS, REACT]) })

    button(list.up, 'PHP').focus()
    await user.keyboard(' ')

    expect(namesIn('Langages')).toEqual(['PHP', 'TypeScript'])
    expect(button(list.down, 'PHP')).toHaveFocus()
    expect(screen.getByText(list.moved('PHP', 1, 2))).toBeInTheDocument()
    expect(bodies).toEqual([{ skills: [3, 1, 2] }])
  })

  it('does not move a skill out of its category', async () => {
    const { calls, user } = await open()

    await user.click(button(list.down, 'PHP'))
    await user.click(button(list.up, 'React'))
    await user.click(categoryButton(list.up, 'Langages'))

    expect(writes(calls)).toEqual([])
  })

  it('moves a whole category and announces its new position', async () => {
    const { bodies, user } = await open(SKILLS, { [ORDER]: json([REACT, TS, PHP]) })

    await user.click(categoryButton(list.down, 'Langages'))

    expect(categories()).toEqual(['Frontend', 'Langages'])
    expect(categoryButton(list.up, 'Langages')).toHaveFocus()
    expect(screen.getByText(collection.groupMoved('Langages', 2, 2))).toBeInTheDocument()
    expect(bodies).toEqual([{ skills: [2, 1, 3] }])
  })

  it('restores the previous order and says why', async () => {
    const { user } = await open(SKILLS, { [ORDER]: status(500) })

    await user.click(categoryButton(list.down, 'Langages'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(texts.apiErrors.server),
    )
    expect(categories()).toEqual(['Langages', 'Frontend'])
  })

  it.each([
    ['a skill', () => button(list.up, 'PHP'), list.moved('PHP', 1, 2)],
    [
      'a category',
      () => categoryButton(list.down, 'Langages'),
      collection.groupMoved('Langages', 2, 2),
    ],
  ])('announces again %s moved after a rollback', async (_, control, moved) => {
    const pending = deferred()
    const { replies, user } = await open(SKILLS, { [ORDER]: pending.reply })
    await user.click(control())
    expect(screen.getByText(moved).parentElement).toHaveAttribute('role', 'status')

    await act(async () => pending.resolve(new Response(null, { status: 500 })))

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(moved)).not.toBeInTheDocument()

    replies[ORDER] = json(SKILLS)
    await user.click(control())

    expect(screen.getByText(moved).parentElement).toHaveAttribute('role', 'status')
  })

  it('sends only the latest order after quick moves', async () => {
    const pending = deferred()
    const { bodies, replies, user } = await open(SKILLS, { [ORDER]: pending.reply })

    await user.click(button(list.up, 'PHP'))
    await user.click(categoryButton(list.down, 'Langages'))
    await user.click(button(list.down, 'PHP'))

    replies[ORDER] = json([REACT, TS, PHP])
    await act(async () => pending.resolve(Response.json([PHP, TS, REACT])))

    expect(bodies).toEqual([{ skills: [3, 1, 2] }, { skills: [2, 1, 3] }])
  })

  it('reloads a list that changed elsewhere and says so', async () => {
    const { replies, user } = await open(SKILLS, { [ORDER]: refusal('skills') })
    replies[READ] = json([TS, REACT])

    await user.click(button(list.up, 'PHP'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      collection.orderFailed(collection.stale),
    )
    expect(namesIn('Langages')).toEqual(['TypeScript'])
  })
})

describe('SkillsPage first skill', () => {
  it('highlights one action at a time, then leads to the next step', async () => {
    const created = { id: 4, category: 'Langages', name: 'Go' }
    const { replies, user } = await open([], { [CREATE]: json(created, 201) })
    expect(highlighted()).toEqual([addButton()])

    await user.click(addButton())
    expect(highlighted()).toEqual([submit(newForm(), collection.create)])
    await user.type(category(newForm()), 'Langages')
    await user.type(nameField(newForm()), 'Go')
    replies[READ] = json([created])
    await user.click(submit(newForm(), collection.create))

    const link = await screen.findByRole('link', {
      name: texts.nextStep.next(texts.home.stepNames.profile),
    })
    expect(link).toHaveAttribute('href', '/profile')
    expect(highlighted()).toEqual([])
  })
})
