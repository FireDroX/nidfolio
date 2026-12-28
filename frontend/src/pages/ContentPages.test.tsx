import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PathStep } from '#api/path-steps'
import type { Profile } from '#api/profile'
import type { Skill } from '#api/skills'
import { PREVIEW_DEBOUNCE_MS } from '#hooks/usePreview'
import { account, deferred, PORTFOLIO, status, stubApi, type Reply } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const { list, collection, preview: previewTexts } = texts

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

const step = (id: number, title: string): PathStep => ({
  id,
  kind: 'education',
  title: { fr: title, en: null },
  place: 'Lyon',
  startedOn: '2025-09-01',
  endedOn: null,
  description: { fr: null, en: null },
  stack: [],
})

const STEPS = [step(1, 'BUT'), step(2, 'Licence')]
const SKILL: Skill = { id: 1, category: 'Langages', name: 'TypeScript' }

const json =
  (body: unknown, code = 200): Reply =>
  () =>
    Response.json(body, { status: code })

const PAGES = [
  ['/profile', ''],
  ['/path', '/about'],
  ['/skills', '/about'],
] as const

function open(path: string, replies: Record<string, Reply> = {}) {
  const api = stubApi({
    [ME]: account,
    'GET /api/portfolio/profile': json(PROFILE),
    'GET /api/portfolio/path-steps': json(STEPS),
    'GET /api/portfolio/skills': json([SKILL]),
    ...replies,
  })
  renderApp(path)
  return { ...api, user: userEvent.setup({ applyAccept: false }) }
}

const frame = () => screen.getByTitle<HTMLIFrameElement>(previewTexts.frame)
const shownFrame = () => screen.findByTitle<HTMLIFrameElement>(previewTexts.frame)
const button = (name: string) => screen.getByRole('button', { name })
const debounce = async () => {
  await act(() => vi.advanceTimersByTimeAsync(0))
  await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS))
}
const reloadedAfter = async (before: HTMLElement) => {
  await debounce()
  await waitFor(() => expect(frame()).not.toBe(before))
}
const precedes = (first: Node, second: Node) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:picture')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('preview next to the content pages', () => {
  it.each(PAGES)('shows the site on %s in phone width', async (path, page) => {
    open(path)

    const shown = await shownFrame()

    expect(shown.getAttribute('src')).toBe(`https://sites.example.test/_preview/draft${page}`)
    expect(button(previewTexts.devices.mobile)).toHaveAttribute('aria-pressed', 'true')
    expect(button(previewTexts.devices.desktop)).toHaveAttribute('aria-pressed', 'false')
  })

  it.each(['/path', '/skills'])(
    'shows the home page on %s when the about page is hidden',
    async (path) => {
      open(path, {
        'GET /api/portfolio': json({
          ...PORTFOLIO,
          config: { version: 1, pages: { about: false } },
        }),
      })

      expect((await shownFrame()).getAttribute('src')).toBe(
        'https://sites.example.test/_preview/draft',
      )
    },
  )

  it.each(PAGES)('keeps the preview behind its button on a phone on %s', async (path) => {
    vi.stubGlobal('innerWidth', 390)
    const { calls, user } = open(path)
    const toggle = await screen.findByRole('button', { name: previewTexts.show })

    const content =
      path === '/profile'
        ? await screen.findByRole('form', { name: texts.profile.identity.heading })
        : await screen.findByRole('button', {
            name: path === '/path' ? texts.path.add : texts.skills.add,
          })

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(precedes(toggle, content)).toBe(true)
    expect(precedes(screen.getByRole('heading', { level: 1 }), toggle)).toBe(true)
    expect(screen.queryByTitle(previewTexts.frame)).not.toBeInTheDocument()
    expect(calls).not.toContain('POST /api/portfolio/preview')

    await user.click(toggle)

    expect(precedes(await shownFrame(), content)).toBe(true)
  })
})

describe('preview after a save', () => {
  async function openSaving(path: string, replies: Record<string, Reply>) {
    let previews = 0
    const page = open(path, {
      'POST /api/portfolio/preview': () => {
        previews += 1
        const expiresAt = new Date(Date.now() + 900_000).toISOString()
        return json({ url: `https://sites.example.test/_preview/${previews}`, expiresAt }, 201)()
      },
      ...replies,
    })
    const before = await shownFrame()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    return { ...page, before }
  }

  const saveProfile = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(texts.profile.identity.location), 'Lyon')
    await user.click(button(texts.profile.identity.save))
  }

  it('reloads after the profile is saved', async () => {
    const { user, before } = await openSaving('/profile', {
      'PATCH /api/portfolio/profile': json({ ...PROFILE, location: 'Lyon' }),
    })

    await saveProfile(user)

    await reloadedAfter(before)
  })

  it('does not reload after a refused save', async () => {
    const { user, before } = await openSaving('/profile', {
      'PATCH /api/portfolio/profile': status(500),
    })

    await saveProfile(user)

    await screen.findByRole('alert')
    await debounce()
    expect(frame()).toBe(before)
  })

  it('reloads after the availability and the links are saved', async () => {
    const { user, before: first } = await openSaving('/profile', {
      'PUT /api/portfolio/availability': json(PROFILE),
      'PUT /api/portfolio/links': json(PROFILE),
    })

    await user.selectOptions(
      screen.getByRole('combobox', { name: texts.profile.availability.lookingFor }),
      'job',
    )
    await user.click(button(texts.profile.availability.save))
    await reloadedAfter(first)
    const second = frame()

    await user.click(button(texts.profile.links.add))
    await user.type(screen.getByLabelText(texts.profile.links.label), 'Blog')
    await user.type(screen.getByLabelText(texts.profile.links.address), 'https://example.org')
    await user.click(button(texts.profile.links.save))
    await reloadedAfter(second)
  })

  it('reloads after the avatar is saved and removed', async () => {
    const { user, before: first } = await openSaving('/profile', {
      'GET /api/portfolio/avatar': () =>
        new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/webp' } }),
      'PUT /api/portfolio/avatar': status(204),
      'DELETE /api/portfolio/avatar': status(204),
    })

    await user.upload(
      screen.getByLabelText(texts.profile.avatar.label),
      new File(['a'], 'me.png', { type: 'image/png' }),
    )
    fireEvent.load(screen.getByRole('img', { name: texts.profile.avatar.previewAlt }))
    const form = within(screen.getByRole('form', { name: texts.profile.avatar.heading }))
    await user.click(form.getByRole('button', { name: texts.profile.avatar.save }))
    await reloadedAfter(first)
    const second = frame()

    await user.click(await screen.findByRole('button', { name: texts.profile.avatar.remove }))
    await user.click(button(texts.profile.avatar.removeConfirm))
    await reloadedAfter(second)
  })

  it('reloads once a new order is confirmed, not before', async () => {
    const pending = deferred()
    const { user, before } = await openSaving('/path', {
      'PUT /api/portfolio/path-steps/order': pending.reply,
    })

    await user.click(button(list.action(list.down, 'BUT')))
    await debounce()
    expect(frame()).toBe(before)

    await act(async () => pending.resolve(Response.json([STEPS[1], STEPS[0]])))

    await reloadedAfter(before)
  })

  it('does not reload after a refused order', async () => {
    const { user, before } = await openSaving('/path', {
      'PUT /api/portfolio/path-steps/order': status(500),
    })

    await user.click(button(list.action(list.down, 'BUT')))

    await screen.findByRole('alert')
    await debounce()
    expect(frame()).toBe(before)
  })

  it('reloads after a skill is added, changed and deleted', async () => {
    const added = { id: 2, category: 'Langages', name: 'PHP' }
    const { user, before: first } = await openSaving('/skills', {
      'POST /api/portfolio/skills': json(added, 201),
      'PATCH /api/portfolio/skills/2': json({ ...added, name: 'PHP 8' }),
      'DELETE /api/portfolio/skills/2': status(204),
    })

    await user.click(await screen.findByRole('button', { name: texts.skills.add }))
    await user.type(screen.getByLabelText(texts.skills.category), 'Langages')
    await user.type(screen.getByLabelText(texts.skills.name), 'PHP')
    await user.click(button(collection.create))
    await reloadedAfter(first)
    const second = frame()

    await user.click(button(list.action(collection.edit, 'PHP')))
    await user.type(screen.getByLabelText(texts.skills.name), ' 8')
    await user.click(button(collection.save))
    await reloadedAfter(second)
    const third = frame()

    await user.click(button(list.action(list.remove, 'PHP 8')))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: list.remove }),
    )
    await reloadedAfter(third)
  })

  it('does not reload after a skill that could not be added', async () => {
    const { user, before } = await openSaving('/skills', {
      'POST /api/portfolio/skills': status(500),
    })

    await user.click(await screen.findByRole('button', { name: texts.skills.add }))
    await user.type(screen.getByLabelText(texts.skills.category), 'Langages')
    await user.type(screen.getByLabelText(texts.skills.name), 'PHP')
    await user.click(button(collection.create))

    await screen.findByRole('alert')
    await debounce()
    expect(frame()).toBe(before)
  })
})
