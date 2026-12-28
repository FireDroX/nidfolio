import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_IMAGE_BYTES } from '#lib/image-file'
import { account, deferred, offline, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { json, project, quotaOf } from '../test/projects'
import { texts } from '../texts'

const ID = 'aaaaaaaaaaaaaaaa'
const LIST = 'GET /api/portfolio/projects'
const READ = `GET /api/portfolio/projects/${ID}/image`
const PREVIEW = 'POST /api/portfolio/preview'
const PUT = `PUT /api/portfolio/projects/${ID}/image`
const DELETE = `DELETE /api/portfolio/projects/${ID}/image`
const PATCH = `PATCH /api/portfolio/projects/${ID}`

const { projects, collection, leave } = texts
const labels = projects.image

const ORBITE = project(ID, 'Orbite')
const ILLUSTRATED = project(ID, 'Orbite', { imageVersion: 'image-1' })

const picture: Reply = () =>
  new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } })
const saved = json({ imageVersion: 'image-2' })

const file = (size = 3, name = 'shot.png') =>
  new File([new Uint8Array(size)], name, { type: 'image/png' })

let created: Blob[]

beforeEach(() => {
  created = []
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${created.push(blob)}`)
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(item = ORBITE, replies: Record<string, Reply> = {}) {
  const api = stubApi({
    'GET /api/auth/me': account,
    [LIST]: json([item]),
    'GET /api/portfolio/projects/quota': quotaOf(),
    [READ]: picture,
    ...replies,
  })
  renderApp('/projects')
  await screen.findByRole('button', { name: projects.add })
  return { ...api, user: userEvent.setup({ applyAccept: false }) }
}

type User = ReturnType<typeof userEvent.setup>

const editButton = () =>
  screen.getByRole('button', { name: texts.list.action(collection.edit, 'Orbite') })
const edit = (user: User) => user.click(editButton())
const form = () =>
  within(screen.getByRole('form', { name: projects.editHeading('Orbite') }))
const queryForm = () =>
  screen.queryByRole('form', { name: projects.editHeading('Orbite') })
const input = () => form().getByLabelText<HTMLInputElement>(labels.label)
const preview = () => screen.queryByRole('img', { name: labels.previewAlt })
const thumbnail = () => screen.findByRole('img', { name: labels.currentAlt('Orbite') })
const saveButton = () => form().getByRole('button', { name: collection.save })
const nameField = () => form().getByLabelText(projects.name)
const removeButton = () => screen.queryByRole('button', { name: labels.remove })
const dialog = () => screen.getByRole('alertdialog', { name: labels.removeTitle })
const confirmRemoval = () =>
  within(dialog()).getByRole('button', { name: labels.removeConfirm })
const writes = (calls: string[]) =>
  calls.filter((call) => !call.startsWith('GET ') && call !== PREVIEW)
const reads = (calls: string[]) => calls.filter((call) => call === READ)

describe('project thumbnail in the list', () => {
  it('is fetched with the session, with its alternative text', async () => {
    let attempts = 0
    const { calls } = await open(ILLUSTRATED, {
      [READ]: () => (attempts++ === 0 ? new Response(null, { status: 401 }) : picture()),
      'POST /api/auth/refresh': status(204),
    })

    expect(await thumbnail()).toHaveAttribute('src', expect.stringMatching(/^blob:/))
    expect(calls).toContain('POST /api/auth/refresh')
  })

  it('asks for nothing without a thumbnail', async () => {
    const { calls } = await open()

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText(labels.none)).toBeInTheDocument()
    expect(calls).not.toContain(READ)
  })

  it('says there is no thumbnail when the file is missing', async () => {
    const { calls } = await open(ILLUSTRATED, { [READ]: status(404) })

    expect(await screen.findByText(labels.none)).toBeInTheDocument()
    expect(calls).toContain(READ)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('offers to retry a failed load', async () => {
    const { replies, user } = await open(ILLUSTRATED, { [READ]: status(500) })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${labels.loadFailed} ${texts.apiErrors.server}`,
    )

    replies[READ] = picture
    await user.click(screen.getByRole('button', { name: texts.common.retry }))

    await thumbnail()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('project thumbnail in the form', () => {
  it('is only announced while the project is being created', async () => {
    const { user } = await open()

    await user.click(screen.getByRole('button', { name: projects.add }))

    expect(screen.getByText(labels.creationHint)).toBeInTheDocument()
    expect(screen.queryByLabelText(labels.label)).not.toBeInTheDocument()
  })

  it('previews the chosen file before any request, and cancel forgets it', async () => {
    const { calls, user } = await open()
    await edit(user)
    expect(input()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif')
    expect(input()).toHaveAccessibleDescription(labels.hint)
    expect(removeButton()).not.toBeInTheDocument()
    const chosen = file()

    await user.upload(input(), chosen)

    expect(preview()).toHaveAttribute('src', expect.stringMatching(/^blob:/))
    expect(created).toContain(chosen)
    expect(writes(calls)).toEqual([])

    await user.click(form().getByRole('button', { name: collection.cancel }))
    await edit(user)

    expect(preview()).not.toBeInTheDocument()
    expect(input().value).toBe('')
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['an empty file', 0, labels.empty],
    ['a file over 10 MiB', MAX_IMAGE_BYTES + 1, labels.tooHeavy],
  ])('refuses %s without sending it', async (_, size, message) => {
    const { calls, user } = await open()
    await edit(user)

    await user.upload(input(), file(size))

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(input()).toHaveAttribute('aria-invalid', 'true')
    expect(input()).toHaveAccessibleDescription(`${labels.hint} ${message}`)
    expect(input().value).toBe('')
    expect(preview()).not.toBeInTheDocument()
    await user.click(saveButton())
    expect(writes(calls)).toEqual([])
  })

  it('refuses an image the browser cannot display', async () => {
    const { calls, user } = await open()
    await edit(user)
    await user.upload(input(), file(3, 'page.png'))

    fireEvent.error(preview()!)

    expect(screen.getByRole('alert')).toHaveTextContent(labels.undisplayable)
    expect(preview()).not.toBeInTheDocument()
    expect(input().value).toBe('')
    await user.click(saveButton())
    expect(writes(calls)).toEqual([])
  })

  it('asks before leaving with a chosen image', async () => {
    const { user } = await open()
    await edit(user)
    await user.upload(input(), file())

    await user.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(screen.getByRole('alertdialog', { name: leave.title })).toBeInTheDocument()
  })

  it('sends the image alone, then shows it', async () => {
    const sending = deferred()
    const { calls, bodies, user } = await open(ORBITE, { [PUT]: sending.reply })
    await edit(user)
    const chosen = file()
    await user.upload(input(), chosen)

    await user.click(saveButton())
    expect(input()).toHaveAttribute('aria-disabled', 'true')
    await user.upload(input(), file(3, 'other.png'))
    await act(async () => sending.resolve(Response.json({ imageVersion: 'image-2' })))

    await thumbnail()
    expect(queryForm()).not.toBeInTheDocument()
    expect(editButton()).toHaveFocus()
    expect(writes(calls)).toEqual([PUT])
    expect((bodies[0] as FormData).get('file')).toBe(chosen)
  })

  it('fetches the image again once replaced', async () => {
    const { calls, user } = await open(ILLUSTRATED, { [PUT]: saved })
    await thumbnail()
    const before = reads(calls).length
    await edit(user)
    await user.upload(input(), file())

    await user.click(saveButton())

    await waitFor(() => expect(reads(calls).length).toBeGreaterThan(before))
    await thumbnail()
  })

  it('sends the image first, then the other changes', async () => {
    const { calls, bodies, user } = await open(ORBITE, {
      [PUT]: saved,
      [PATCH]: json({ ...ORBITE, name: 'Orbite 2', imageVersion: 'image-2' }),
    })
    await edit(user)
    await user.upload(input(), file())
    await user.type(nameField(), ' 2')

    await user.click(saveButton())

    await screen.findByRole('img', { name: labels.currentAlt('Orbite 2') })
    expect(writes(calls)).toEqual([PUT, PATCH])
    expect(bodies[1]).toEqual({ name: 'Orbite 2' })
  })

  it('does not send the image again after the rest failed', async () => {
    const { calls, replies, user } = await open(ORBITE, {
      [PUT]: saved,
      [PATCH]: offline,
    })
    await edit(user)
    await user.upload(input(), file())
    await user.type(nameField(), ' 2')

    await user.click(saveButton())

    expect(await form().findByRole('alert')).toHaveTextContent(
      `${labels.savedAlone} ${texts.apiErrors.network}`,
    )
    await thumbnail()

    replies[PATCH] = json({ ...ORBITE, name: 'Orbite 2', imageVersion: 'image-2' })
    await user.click(saveButton())

    await waitFor(() => expect(queryForm()).not.toBeInTheDocument())
    expect(writes(calls)).toEqual([PUT, PATCH, PATCH])
  })

  it('says the image was saved when the server refuses another field', async () => {
    const { calls, replies, user } = await open(ORBITE, {
      [PUT]: saved,
      [PATCH]: json({ field: 'slug' }, 409),
    })
    const address = () => form().getByLabelText(projects.address)
    const notice = () => form().queryByText(labels.savedAlone)
    await edit(user)
    await user.upload(input(), file())
    await user.clear(address())
    await user.type(address(), 'prise')

    await user.click(saveButton())

    expect(await form().findByText(projects.slugTaken)).toBeInTheDocument()
    expect(notice()).toHaveAttribute('role', 'alert')
    expect(address()).toHaveFocus()

    await user.type(address(), '-2')
    expect(notice()).not.toBeInTheDocument()

    await user.click(saveButton())

    expect(await form().findByText(projects.slugTaken)).toBeInTheDocument()
    expect(notice()).toBeInTheDocument()
    expect(writes(calls)).toEqual([PUT, PATCH, PATCH])

    replies[PATCH] = json({ ...ORBITE, slug: 'libre', imageVersion: 'image-2' })
    await user.clear(address())
    await user.type(address(), 'libre')
    await user.click(saveButton())

    await waitFor(() => expect(queryForm()).not.toBeInTheDocument())
  })

  it('announces no saved image when only another field is refused', async () => {
    const { calls, user } = await open(ILLUSTRATED, {
      [PATCH]: json({ field: 'slug' }, 409),
    })
    await edit(user)
    await user.type(form().getByLabelText(projects.address), '-2')

    await user.click(saveButton())

    expect(await form().findByText(projects.slugTaken)).toBeInTheDocument()
    expect(form().queryByRole('alert')).not.toBeInTheDocument()
    expect(writes(calls)).toEqual([PATCH])
  })

  it.each<[string, Reply, string]>([
    ['400', json({ field: 'file' }, 400), labels.refused],
    ['413', json({ field: 'file' }, 413), labels.tooLarge],
    ['a 413 without field', status(413), labels.tooLarge],
    ['409', json({ code: 'upload_in_progress' }, 409), labels.inProgress],
  ])('explains %s on the field and saves nothing else', async (_, reply, message) => {
    const { calls, user } = await open(ORBITE, { [PUT]: reply })
    await edit(user)
    await user.upload(input(), file())
    await user.type(nameField(), ' 2')

    await user.click(saveButton())

    expect(await form().findByRole('alert')).toHaveTextContent(message)
    expect(input()).toHaveFocus()
    expect(input()).toHaveAccessibleDescription(`${labels.hint} ${message}`)
    expect(preview()).toBeInTheDocument()
    expect(nameField()).toHaveValue('Orbite 2')
    expect(writes(calls)).toEqual([PUT])
  })

  it.each<[string, Reply, string]>([
    [
      '429',
      status(429, { 'Retry-After': '30' }),
      texts.apiErrors.rateLimited(30),
    ],
    ['503', status(503), texts.apiErrors.server],
  ])('keeps the usual message for %s', async (_, reply, message) => {
    const { calls, user } = await open(ORBITE, { [PUT]: reply })
    await edit(user)
    await user.upload(input(), file())

    await user.click(saveButton())

    expect(await form().findByRole('alert')).toHaveTextContent(
      `${texts.form.notSaved} ${message}`,
    )
    expect(preview()).toBeInTheDocument()
    expect(writes(calls)).toEqual([PUT])
  })

  it('drops a project deleted meanwhile', async () => {
    const { replies, user } = await open(ORBITE, { [PUT]: status(404) })
    await edit(user)
    await user.upload(input(), file())
    replies[LIST] = json([])

    await user.click(saveButton())

    expect(await screen.findByText(texts.collection.gone)).toBeInTheDocument()
    expect(queryForm()).not.toBeInTheDocument()
  })

  it('removes the image after confirmation, keeping the form and its draft', async () => {
    const { calls, user } = await open(ILLUSTRATED, { [DELETE]: status(204) })
    await thumbnail()
    await edit(user)
    await user.type(nameField(), ' 2')

    await user.click(removeButton()!)
    expect(writes(calls)).toEqual([])
    await user.click(confirmRemoval())

    await waitFor(() => expect(input()).toHaveFocus())
    expect(writes(calls)).toEqual([DELETE])
    expect(nameField()).toHaveValue('Orbite 2')
    expect(removeButton()).not.toBeInTheDocument()
    expect(screen.getByText(labels.removed)).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('forgets the choice already sent when that image is removed', async () => {
    const { calls, user } = await open(ORBITE, {
      [PUT]: saved,
      [PATCH]: offline,
      [DELETE]: status(204),
    })
    await edit(user)
    await user.upload(input(), file())
    await user.type(nameField(), ' 2')
    await user.click(saveButton())
    await form().findByRole('alert')

    await user.click(removeButton()!)
    await user.click(confirmRemoval())

    await waitFor(() => expect(input()).toHaveFocus())
    expect(preview()).not.toBeInTheDocument()
    expect(input().value).toBe('')
    expect(writes(calls)).toEqual([PUT, PATCH, DELETE])
  })

  it.each([
    [409, labels.inProgress],
    [500, `${labels.notRemoved} ${texts.apiErrors.server}`],
  ])('stays open and explains a %i on removal', async (code, message) => {
    const { user } = await open(ILLUSTRATED, { [DELETE]: status(code) })
    await edit(user)

    await user.click(removeButton()!)
    await user.click(confirmRemoval())

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message)
  })
})
