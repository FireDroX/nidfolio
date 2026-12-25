import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Profile } from '#api/profile'
import { MAX_IMAGE_BYTES } from '#lib/image-file'
import { account, deferred, offline, status, stubApi, type Reply } from '../../test/api'
import { renderApp } from '../../test/app'
import { texts } from '../../texts'

const ME = 'GET /api/auth/me'
const PROFILE_CALL = 'GET /api/portfolio/profile'
const READ = 'GET /api/portfolio/avatar'
const PUT = 'PUT /api/portfolio/avatar'
const DELETE = 'DELETE /api/portfolio/avatar'

const labels = texts.profile.avatar

const PROFILE: Profile = {
  displayName: 'Ada Lovelace',
  headline: { fr: 'Développeuse', en: null },
  bio: { fr: null, en: null },
  about: { fr: null, en: null },
  location: null,
  contactEmail: null,
  defaultLocale: 'fr',
  availability: null,
  links: [],
  hasAvatar: false,
}

const picture: Reply = () =>
  new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } })
const done = status(204)

const file = (size = 3, name = 'me.png', type = 'image/png') =>
  new File([new Uint8Array(size)], name, { type })

let created: Blob[]
let revoked: string[]

beforeEach(() => {
  created = []
  revoked = []
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${created.push(blob)}`)
  URL.revokeObjectURL = vi.fn((url: string) => void revoked.push(url))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function open(hasAvatar: boolean, replies: Record<string, Reply> = {}) {
  const api = stubApi({
    [ME]: account,
    [PROFILE_CALL]: () => Response.json({ ...PROFILE, hasAvatar }),
    [READ]: picture,
    ...replies,
  })
  renderApp('/profile')
  await screen.findByRole('form', { name: labels.heading })
  return { ...api, user: userEvent.setup({ applyAccept: false }) }
}

const form = () => within(screen.getByRole('form', { name: labels.heading }))
const input = () => screen.getByLabelText<HTMLInputElement>(labels.label)
const current = () => screen.findByRole('img', { name: labels.currentAlt })
const preview = () => screen.queryByRole('img', { name: labels.previewAlt })
const saveButton = () => form().getByRole('button', { name: labels.save })
const cancelButton = () => form().getByRole('button', { name: labels.cancel })
const removeButton = () => screen.queryByRole('button', { name: labels.remove })
const dialog = () => screen.queryByRole('alertdialog', { name: labels.removeTitle })
const confirmRemoval = () =>
  within(dialog()!).getByRole('button', { name: labels.removeConfirm })
const announced = () => form().getByRole('status')
const writes = (calls: string[]) => calls.filter((call) => !call.startsWith('GET '))
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

async function choose(user: ReturnType<typeof userEvent.setup>, chosen = file()) {
  await user.upload(input(), chosen)
  const shown = preview()
  if (shown) {
    fireEvent.load(shown)
  }
}

describe('AvatarSection', () => {
  it('comes first and says there is no avatar without asking for one', async () => {
    const { calls } = await open(false)

    expect(screen.getAllByRole('form')[0]).toHaveAccessibleName(labels.heading)
    expect(screen.getByText(labels.none)).toBeInTheDocument()
    expect(removeButton()).not.toBeInTheDocument()
    expect(input()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif')
    expect(input()).toHaveAccessibleDescription(labels.hint)
    expect(calls).not.toContain(READ)
  })

  it('shows the current avatar, fetched with the session', async () => {
    const { calls } = await open(true)

    expect(await current()).toHaveAttribute('src', expect.stringMatching(/^blob:/))
    expect(calls).toContain(READ)
    expect(removeButton()).toBeInTheDocument()
  })

  it('renews the session to fetch the avatar', async () => {
    let attempts = 0
    const { calls } = await open(true, {
      [READ]: () => (attempts++ === 0 ? new Response(null, { status: 401 }) : picture()),
      'POST /api/auth/refresh': done,
    })

    await current()
    expect(calls).toContain('POST /api/auth/refresh')
  })

  it('treats a missing file as no avatar', async () => {
    await open(true, { [READ]: status(404) })

    expect(await screen.findByText(labels.none)).toBeInTheDocument()
    expect(removeButton()).not.toBeInTheDocument()
  })

  it('offers to retry a failed load without blocking a replacement', async () => {
    const { replies, user } = await open(true, { [READ]: status(500) })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${labels.loadFailed} ${texts.apiErrors.server}`,
    )
    await choose(user)
    expect(saveButton()).toHaveAttribute('aria-disabled', 'false')

    replies[READ] = picture
    await user.click(screen.getByRole('button', { name: texts.common.retry }))

    await current()
    expect(input()).toHaveFocus()
  })

  it('previews the chosen file before sending, and forgets it on cancel', async () => {
    const { calls, user } = await open(false)
    const chosen = file()

    await choose(user, chosen)

    expect(preview()).toHaveClass('object-cover')
    expect(created).toContain(chosen)
    expect(announced()).toHaveTextContent(labels.ready)
    expect(writes(calls)).toEqual([])

    const source = preview()!.getAttribute('src')
    await user.click(cancelButton())

    expect(preview()).not.toBeInTheDocument()
    expect(revoked).toContain(source)
    expect(input()).toHaveFocus()
    expect(input().value).toBe('')
    expect(writes(calls)).toEqual([])
  })

  it('waits for the preview before sending', async () => {
    const { calls, user } = await open(false)

    await user.upload(input(), file())
    await user.click(saveButton())

    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
    expect(writes(calls)).toEqual([])
  })

  it('sends the file once, then shows the avatar of the server', async () => {
    const sending = deferred()
    const { calls, bodies, user } = await open(false, { [PUT]: sending.reply })
    const chosen = file()
    await choose(user, chosen)

    await user.click(saveButton())
    await user.click(saveButton())

    expect(announced()).toHaveTextContent(labels.saving)
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
    expect(writes(calls)).toEqual([PUT])
    const body = bodies[0] as FormData
    expect(body.get('file')).toBe(chosen)

    await act(async () => sending.resolve(new Response(null, { status: 204 })))

    await current()
    expect(calls.at(-1)).toBe(READ)
    expect(announced()).toHaveTextContent(labels.saved)
    expect(preview()).not.toBeInTheDocument()
    expect(input()).toHaveFocus()
    expect(removeButton()).toBeInTheDocument()
  })

  it.each<[string, Reply, string]>([
    ['400', () => Response.json({ field: 'file' }, { status: 400 }), labels.refused],
    ['413', status(413), labels.tooLarge],
    ['409', status(409), labels.inProgress],
    [
      '429',
      status(429, { 'Retry-After-avatarUpload': '30' }),
      `${labels.notSaved} ${texts.apiErrors.rateLimited(30)}`,
    ],
    ['503', status(503), `${labels.notSaved} ${texts.apiErrors.server}`],
    ['a network failure', offline, `${labels.notSaved} ${texts.apiErrors.network}`],
  ])('explains %s and keeps the choice', async (_, reply, message) => {
    const { replies, user } = await open(false, { [PUT]: reply })
    await choose(user)

    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(input()).toHaveAccessibleDescription(`${labels.hint} ${message}`)
    expect(preview()).toBeInTheDocument()
    expect(saveButton()).toHaveFocus()

    replies[PUT] = done
    await user.click(saveButton())
    await current()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['an empty file', 0, labels.empty],
    ['a file over 10 MiB', MAX_IMAGE_BYTES + 1, labels.tooHeavy],
  ])('refuses %s without sending it', async (_, size, message) => {
    const { calls, user } = await open(false)

    await choose(user, file(size))

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(preview()).not.toBeInTheDocument()
    expect(input().value).toBe('')
    expect(writes(calls)).toEqual([])
  })

  it('accepts a file of exactly 10 MiB', async () => {
    const { user } = await open(false)
    await choose(user, file(MAX_IMAGE_BYTES))
    expect(preview()).toBeInTheDocument()
  })

  it('cannot send an image the browser cannot display', async () => {
    const { calls, user } = await open(false)
    await user.upload(input(), file(3, 'page.png'))

    fireEvent.error(preview()!)

    expect(screen.getByRole('alert')).toHaveTextContent(labels.undisplayable)
    expect(preview()).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: labels.save })).not.toBeInTheDocument()
    expect(writes(calls)).toEqual([])
  })

  it('asks before leaving with a chosen image', async () => {
    const { user } = await open(false)
    await choose(user)

    await user.click(screen.getByRole('link', { name: texts.layout.home }))

    expect(screen.getByRole('alertdialog', { name: texts.leave.title })).toBeInTheDocument()
  })

  it('removes the avatar after confirmation', async () => {
    const { calls, user } = await open(true, { [DELETE]: done })
    await current()

    await user.click(removeButton()!)
    expect(writes(calls)).toEqual([])
    await user.click(confirmRemoval())

    await waitFor(() => expect(input()).toHaveFocus())
    expect(dialog()).not.toBeInTheDocument()
    expect(writes(calls)).toEqual([DELETE])
    expect(screen.getByText(labels.none)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: labels.currentAlt })).not.toBeInTheDocument()
    expect(removeButton()).not.toBeInTheDocument()
    expect(announced()).toHaveTextContent(labels.removed)
  })

  it('keeps the avatar when the removal is cancelled', async () => {
    const { calls, user } = await open(true)
    await current()
    await user.click(removeButton()!)

    await user.click(within(dialog()!).getByRole('button', { name: labels.cancel }))

    await settle()
    expect(dialog()).not.toBeInTheDocument()
    expect(removeButton()).toHaveFocus()
    expect(writes(calls)).toEqual([])
    await current()
  })

  it('stays open with the reason when the removal fails', async () => {
    const sending = deferred()
    const { calls, user } = await open(true, { [DELETE]: sending.reply })
    await current()
    await user.click(removeButton()!)

    await user.click(confirmRemoval())
    await user.click(confirmRemoval())
    await user.keyboard('{Escape}')
    expect(within(dialog()!).getByRole('status')).toHaveTextContent(labels.removing)

    await act(async () => sending.resolve(new Response(null, { status: 500 })))

    expect(within(dialog()!).getByRole('alert')).toHaveTextContent(
      `${labels.notRemoved} ${texts.apiErrors.server}`,
    )
    expect(confirmRemoval()).toHaveFocus()
    expect(writes(calls)).toEqual([DELETE])
  })
})
