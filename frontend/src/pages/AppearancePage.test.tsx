import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Portfolio, Template } from '#api/portfolio'
import {
  account,
  deferred,
  MINIMAL,
  offline,
  PORTFOLIO,
  status,
  stubApi,
  type Reply,
} from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'
const PORTFOLIO_CALL = 'GET /api/portfolio'
const TEMPLATES = 'GET /api/templates'
const PATCH = 'PATCH /api/portfolio/appearance'
const PUBLISH = 'PUT /api/portfolio/publication'
const UNPUBLISH = 'DELETE /api/portfolio/publication'
const LINK_COPY = 'PUT /api/portfolio/link-copy'
const PREVIEW = 'POST /api/portfolio/preview'

const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads'

const {
  settings,
  template: templateTexts,
  mode,
  fonts,
  colors,
  contrast,
  pages,
  achievements,
  publication,
} = texts.appearance
const { preview } = texts

const SIGNATURE: Template = {
  slug: 'signature',
  name: 'Signature',
  defaults: { ...MINIMAL.defaults, fonts: { display: 'urbanist', text: 'urbanist' } },
}

const BASE = PORTFOLIO as Portfolio

const answer =
  (changes: Partial<Portfolio> = {}): Reply =>
  () =>
    Response.json({ ...BASE, ...changes })

const templates: Reply = () => Response.json([MINIMAL, SIGNATURE])

let previews = 0

const previewReply: Reply = () => {
  previews += 1
  return Response.json(
    {
      url: `https://sites.example.test/_preview/${previews}`,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    },
    { status: 201 },
  )
}

async function open(changes: Partial<Portfolio> = {}, replies: Record<string, Reply> = {}) {
  previews = 0
  const api = stubApi({
    [ME]: account,
    [PORTFOLIO_CALL]: answer(changes),
    [TEMPLATES]: templates,
    [PREVIEW]: previewReply,
    ...replies,
  })
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  const user = userEvent.setup()
  const app = renderApp('/appearance')
  await screen.findByRole('form', { name: settings.heading })
  const sent = (call: string) =>
    fetchSpy.mock.calls
      .filter(([path, init]) => `${init?.method ?? 'GET'} ${String(path)}` === call)
      .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : undefined))
  return { ...api, ...app, user, sent }
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const button = (name: string) => screen.getByRole('button', { name })
const select = (name: string) => screen.getByRole('combobox', { name })
const toggle = (name: string) => screen.getByRole('switch', { name })
const radio = (name: string) => screen.findByRole('radio', { name })
const group = (name: string) => within(screen.getByRole('group', { name }))
const light = () => group(colors.legends.light)
const dark = () => group(colors.legends.dark)
const code = (palette: ReturnType<typeof light>, name: string) =>
  palette.getByRole<HTMLInputElement>('textbox', { name })
const frame = () => screen.queryByTitle<HTMLIFrameElement>(preview.frame)
const form = () => within(screen.getByRole('form', { name: settings.heading }))
const save = () => button(settings.save)
const marked = () =>
  [...document.querySelectorAll('[data-variant="mark"]')].map((element) => element.textContent)

async function type(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, value: string) {
  await user.clear(field)
  await user.type(field, value)
}

describe('AppearancePage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('is reached from the navigation', async () => {
    stubApi({ [ME]: account, [TEMPLATES]: templates, [PREVIEW]: previewReply })
    const { address } = renderApp('/')

    await userEvent.click(await screen.findByRole('link', { name: texts.layout.appearance }))

    await screen.findByRole('form', { name: settings.heading })
    expect(address()).toBe('/appearance')
    expect(document.title).toContain(texts.appearance.title)
  })

  it('reads the portfolio again before showing anything, and retries', async () => {
    const { replies, calls } = stubApi({
      [ME]: account,
      [TEMPLATES]: templates,
      [PREVIEW]: previewReply,
    })
    const { router } = renderApp('/account')
    await screen.findByRole('heading', { name: texts.account.title })

    replies[PORTFOLIO_CALL] = offline
    calls.length = 0
    await act(() => router.navigate('/appearance'))

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.network)
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(calls).not.toContain(PREVIEW)

    replies[PORTFOLIO_CALL] = answer({ config: { version: 1, mode: 'dark' } })
    await userEvent.click(button(texts.common.retry))

    await screen.findByRole('form', { name: settings.heading })
    expect(select(mode.label)).toHaveValue('dark')
  })

  it('shows the values of the template while nothing is changed', async () => {
    await open()

    expect(await radio('Minimal')).toBeChecked()
    expect(select(mode.label)).toHaveValue('')
    expect(select(mode.label)).toHaveDisplayValue(mode.fromTemplate(mode.options.auto))
    expect(select(fonts.labels.display)).toHaveDisplayValue(fonts.fromTemplate('Inter'))
    expect(code(light(), colors.names.bg)).toHaveValue('#ffffff')
    expect(code(dark(), colors.names.bg)).toHaveValue('#131417')
    expect(toggle(pages.names.projects)).toBeChecked()
    expect(toggle(achievements.label)).not.toBeChecked()
    expect(toggle(achievements.label)).toHaveAccessibleDescription(achievements.hint)
    expect(screen.queryByText(contrast.heading)).not.toBeInTheDocument()
  })

  it('sends every setting in one complete configuration', async () => {
    const saved: Partial<Portfolio> = {
      template: SIGNATURE,
      config: {
        version: 1,
        mode: 'dark',
        colors: { light: { bg: '#fafafa' }, dark: { accent: '#aabbff' } },
        fonts: { display: 'dm-mono', text: 'urbanist' },
        pages: { about: false, projects: false, contact: false },
        achievements: true,
      },
    }
    const { user, sent } = await open({}, { [PATCH]: answer(saved) })

    await user.click(await radio('Signature'))
    await user.selectOptions(select(mode.label), 'dark')
    await user.selectOptions(select(fonts.labels.display), 'dm-mono')
    await user.selectOptions(select(fonts.labels.text), 'urbanist')
    await type(user, code(light(), colors.names.bg), '#FAFAFA')
    await type(user, code(dark(), colors.names.accent), '#aabbff')
    for (const name of Object.values(pages.names)) {
      await user.click(toggle(name))
    }
    await user.click(toggle(achievements.label))
    await user.click(save())

    await screen.findByText(texts.form.saved)
    expect(sent(PATCH)).toEqual([{ template: 'signature', config: saved.config }])
    expect(screen.queryByText(texts.form.dirty)).not.toBeInTheDocument()
  })

  it('goes back to the values of the template, keeping pages and achievements', async () => {
    const config: Portfolio['config'] = {
      version: 1,
      mode: 'light',
      colors: { light: { bg: '#eeeeee' } },
      fonts: { text: 'dm-mono' },
      pages: { contact: false },
      achievements: true,
    }
    const kept = { version: 1 as const, pages: { contact: false }, achievements: true }
    const { user, sent } = await open({ config }, { [PATCH]: answer({ config: kept }) })

    await user.click(button(settings.reset))

    expect(sent(PATCH)).toEqual([])
    expect(select(mode.label)).toHaveValue('')
    expect(select(fonts.labels.text)).toHaveValue('')
    expect(code(light(), colors.names.bg)).toHaveValue('#ffffff')
    expect(toggle(pages.names.contact)).not.toBeChecked()

    await user.click(save())

    await screen.findByText(texts.form.saved)
    expect(sent(PATCH)).toEqual([{ template: 'minimal', config: kept }])
  })

  it('loses nothing when changing template and coming back', async () => {
    const config: Portfolio['config'] = { version: 1, colors: { light: { bg: '#eeeeee' } } }
    const { user } = await open({ config })

    await user.click(await radio('Signature'))
    expect(code(light(), colors.names.bg)).toHaveValue('#eeeeee')
    expect(select(fonts.labels.text)).toHaveDisplayValue(fonts.fromTemplate('Urbanist'))
    expect(screen.getByText(texts.form.dirty)).toBeInTheDocument()
    await user.click(await radio('Minimal'))

    expect(screen.queryByText(texts.form.dirty)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: texts.collection.cancel })).not.toBeInTheDocument()
    expect(code(light(), colors.names.bg)).toHaveValue('#eeeeee')
  })

  it('cancels the unsaved changes', async () => {
    const { user } = await open()

    await user.selectOptions(select(mode.label), 'dark')
    await user.click(button(texts.collection.cancel))

    expect(select(mode.label)).toHaveValue('')
    expect(save()).toHaveFocus()
    expect(screen.queryByText(texts.form.dirty)).not.toBeInTheDocument()
  })

  it('does not frame the settings as a card when they have unsaved changes', async () => {
    const { user } = await open()

    await user.selectOptions(select(mode.label), 'dark')

    expect(button(texts.collection.cancel)).toBeInTheDocument()
    expect(screen.getByRole('form', { name: settings.heading }).closest('section')).not.toHaveClass(
      'bg-card',
    )
  })

  it('warns about an insufficient contrast without preventing to save', async () => {
    const { user, sent } = await open(
      {},
      { [PATCH]: answer({ config: { version: 1, colors: { light: { ink: '#cccccc' } } } }) },
    )

    await type(user, code(light(), colors.names.ink), '#cccccc')

    const warning = contrast.line(
      colors.legends.light,
      contrast.color(colors.names.ink, '#cccccc'),
      contrast.color(colors.names.bg, '#ffffff'),
      '1,6',
    )
    expect(screen.getByText(warning)).toBeInTheDocument()

    await user.click(save())

    await screen.findByText(texts.form.saved)
    expect(sent(PATCH)).toHaveLength(1)
    expect(screen.getByText(warning)).toBeInTheDocument()
  })

  it('warns about the dark colours too, only when the mode uses them', async () => {
    const { user } = await open()

    await type(user, code(dark(), colors.names.muted), '#222222')
    expect(screen.getByText(contrast.heading)).toBeInTheDocument()

    await user.selectOptions(select(mode.label), 'light')

    expect(screen.queryByText(contrast.heading)).not.toBeInTheDocument()
    expect(dark().getByText(colors.unused)).toBeInTheDocument()
    expect(light().queryByText(colors.unused)).not.toBeInTheDocument()
  })

  it('stays quiet about the colours of the chosen template until one changes', async () => {
    const template: Template = {
      ...SIGNATURE,
      defaults: {
        ...SIGNATURE.defaults,
        colors: {
          ...SIGNATURE.defaults.colors,
          light: { ...SIGNATURE.defaults.colors.light, surface: '#e6e6e6', accent: '#80674d' },
        },
      },
    }
    const { user } = await open({}, { [TEMPLATES]: () => Response.json([MINIMAL, template]) })

    await user.click(await radio('Signature'))
    await type(user, code(light(), colors.names.accent), '#80674D')

    expect(screen.queryByText(contrast.heading)).not.toBeInTheDocument()

    await type(user, code(light(), colors.names.accent), '#81674d')

    expect(
      screen.getByText(
        contrast.line(
          colors.legends.light,
          contrast.color(colors.names.accent, '#81674d'),
          contrast.color(colors.names.surface, '#e6e6e6'),
          '4,2',
        ),
      ),
    ).toBeInTheDocument()
  })

  it('refuses to save an invalid colour code and leads to it', async () => {
    const { user, sent } = await open()
    const field = code(light(), colors.names.accent)

    await type(user, field, '#abc')
    await user.click(save())

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(colors.invalid)
    expect(light().getByLabelText(colors.picker(colors.names.accent))).toHaveValue('#2a3bd0')
    expect(screen.getByText(preview.paused)).toBeInTheDocument()
    expect(sent(PATCH)).toEqual([])

    await user.click(light().getByRole('button', { name: colors.reset(colors.names.accent) }))

    expect(field).toHaveValue('#2a3bd0')
    expect(field).toHaveFocus()
    expect(screen.queryByText(colors.invalid)).not.toBeInTheDocument()
    expect(screen.queryByText(preview.paused)).not.toBeInTheDocument()
  })

  it('keeps the settings usable without the list of templates', async () => {
    const { user, replies } = await open({}, { [TEMPLATES]: status(500) })

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
    expect(await radio('Minimal')).toBeChecked()
    await user.selectOptions(select(mode.label), 'dark')

    replies[TEMPLATES] = templates
    await user.click(button(texts.common.retry))

    expect(await radio('Signature')).not.toBeChecked()
    expect(select(mode.label)).toHaveValue('dark')
  })

  it('keeps offering a template that was withdrawn', async () => {
    await open({}, { [TEMPLATES]: () => Response.json([SIGNATURE]) })

    await radio('Signature')

    expect(await radio('Minimal')).toBeChecked()
  })

  it('puts a refused template on its field and reads the list again', async () => {
    const { user, replies } = await open(
      {},
      { [PATCH]: () => Response.json({ field: 'template' }, { status: 400 }) },
    )
    await user.click(await radio('Signature'))

    replies[TEMPLATES] = () => Response.json([MINIMAL])
    await user.click(save())

    expect(await form().findByText(templateTexts.unavailable)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: 'Signature' })).not.toBeInTheDocument(),
    )
    expect(select(mode.label)).toBeInTheDocument()
  })

  it('explains a refused configuration', async () => {
    const { user } = await open(
      {},
      { [PATCH]: () => Response.json({ field: 'config' }, { status: 400 }) },
    )

    await user.selectOptions(select(mode.label), 'dark')
    await user.click(save())

    expect(await form().findByRole('alert')).toHaveTextContent(settings.refused)
    expect(select(mode.label)).toHaveValue('dark')
  })

  it('reminds that saving a published portfolio changes the site', async () => {
    await open({ status: 'published' })

    expect(screen.getByText(texts.profile.published, { exact: false })).toBeInTheDocument()
    expect(save()).toHaveAccessibleDescription(new RegExp(PORTFOLIO.url))
  })

  it.each([
    ['a draft', 'draft', publication.publish],
    ['a published portfolio', 'published', publication.copy],
  ] as const)('marks a single action on %s, saving first', async (_, state, action) => {
    const { user } = await open({ status: state })
    expect(marked()).toEqual([action])

    await user.selectOptions(select(mode.label), 'dark')

    expect(marked()).toEqual([settings.save])
    expect(button(action)).toHaveAttribute('data-variant', 'outline')

    await user.click(button(texts.collection.cancel))

    expect(marked()).toEqual([action])
  })
})

describe('AppearancePage preview', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows the unsaved settings in an isolated frame', async () => {
    const { user, sent } = await open()

    await waitFor(() => expect(frame()).toBeInTheDocument())
    expect(frame()).toHaveAttribute('src', 'https://sites.example.test/_preview/1')
    expect(frame()?.getAttribute('sandbox')).toBe(SANDBOX)
    expect(frame()).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(frame()).toHaveAttribute('allow', 'fullscreen; gamepad; autoplay')

    await user.selectOptions(select(mode.label), 'dark')

    expect(screen.getByText(preview.updating)).toBeInTheDocument()
    await waitFor(
      () => expect(frame()).toHaveAttribute('src', 'https://sites.example.test/_preview/2'),
      { timeout: 3000 },
    )
    expect(sent(PREVIEW)).toEqual([
      { template: 'minimal', config: { version: 1 } },
      { template: 'minimal', config: { version: 1, mode: 'dark' } },
    ])
    expect(sent(PATCH)).toEqual([])
  })

  it('waits behind its button at the top of a narrow screen', async () => {
    vi.stubGlobal('innerWidth', 390)
    const { user, sent } = await open()
    const show = button(preview.show)
    const section = screen.getByRole('region', { name: publication.heading })

    expect(show).toHaveAttribute('aria-expanded', 'false')
    expect(show.compareDocumentPosition(section)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(frame()).not.toBeInTheDocument()

    await user.selectOptions(select(mode.label), 'dark')
    await user.click(show)

    await waitFor(() => expect(frame()).toBeInTheDocument())
    expect(sent(PREVIEW)).toEqual([{ template: 'minimal', config: { version: 1, mode: 'dark' } }])

    await user.selectOptions(select(mode.label), 'light')

    await waitFor(
      () => expect(frame()).toHaveAttribute('src', 'https://sites.example.test/_preview/2'),
      { timeout: 3000 },
    )
    expect(sent(PREVIEW).at(-1)).toEqual({
      template: 'minimal',
      config: { version: 1, mode: 'light' },
    })
    expect(sent(PATCH)).toEqual([])
  })

  it('switches width without loading the frame again, scaled to the space', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly report: ResizeObserverCallback
        constructor(report: ResizeObserverCallback) {
          this.report = report
        }
        observe() {
          this.report(
            [{ contentRect: { width: 642 } } as ResizeObserverEntry],
            this as unknown as ResizeObserver,
          )
        }
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal('innerHeight', 1200)
    const { user, sent } = await open()
    await waitFor(() => expect(frame()).toBeInTheDocument())
    const first = frame()
    expect(button(preview.devices.desktop)).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveStyle({ width: '1280px', height: '800px', transform: 'scale(0.5)' })

    await user.click(button(preview.devices.mobile))

    expect(button(preview.devices.mobile)).toHaveAttribute('aria-pressed', 'true')
    expect(button(preview.devices.desktop)).toHaveAttribute('aria-pressed', 'false')
    expect(frame()).toBe(first)
    expect(first).toHaveStyle({ width: '390px', height: '844px', transform: 'scale(1)' })
    expect(sent(PREVIEW)).toHaveLength(1)
  })

  it('offers to reload a preview that failed, keeping the settings', async () => {
    const { user, replies } = await open({}, { [PREVIEW]: status(500) })

    expect(await screen.findByRole('alert')).toHaveTextContent(preview.failed)
    await user.selectOptions(select(mode.label), 'dark')

    replies[PREVIEW] = previewReply
    await user.click(button(preview.reload))

    await waitFor(() => expect(frame()).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(select(mode.label)).toHaveValue('dark')
  })
})

describe('AppearancePage publication', () => {
  const heading = () => screen.getByRole('heading', { name: publication.heading })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('publishes a draft and shows its address', async () => {
    const { user, sent } = await open({}, { [PUBLISH]: answer({ status: 'published' }) })
    expect(screen.getByText(publication.draft)).toBeInTheDocument()
    expect(screen.getByText(PORTFOLIO.url)).toBeInTheDocument()

    await user.click(button(publication.publish))

    const link = await screen.findByRole('link', { name: PORTFOLIO.url })
    expect(link).toHaveAttribute('href', PORTFOLIO.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(heading()).toHaveFocus()
    expect(sent(PUBLISH)).toEqual([undefined])
  })

  it('points out a headline left by default without preventing to publish', async () => {
    const { user, sent } = await open({}, { [PUBLISH]: answer({ status: 'published' }) })

    expect(screen.getByText(publication.defaultHeadline)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: publication.writeHeadline })).toHaveAttribute(
      'href',
      '/profile',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await user.click(button(publication.publish))

    await screen.findByRole('link', { name: PORTFOLIO.url })
    expect(sent(PUBLISH)).toHaveLength(1)
    expect(screen.queryByText(publication.defaultHeadline)).not.toBeInTheDocument()
  })

  it.each([
    ['its own headline', { headline: { fr: 'Je cherche un stage' } }],
    ['no headline', { headline: {} }],
    ['the default one, once published', { status: 'published' as const }],
    ['the default one, when suspended', { status: 'suspended' as const }],
  ])('says nothing about the headline of a portfolio with %s', async (_, changes) => {
    await open(changes)

    expect(screen.queryByText(publication.defaultHeadline)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: publication.writeHeadline }),
    ).not.toBeInTheDocument()
  })

  it('sends one publication at a time', async () => {
    const pending = deferred()
    const { user, sent } = await open({}, { [PUBLISH]: pending.reply })

    await user.click(button(publication.publish))
    await user.click(button(publication.publish))

    expect(sent(PUBLISH)).toHaveLength(1)
    expect(screen.getByText(publication.publishing)).toBeInTheDocument()
  })

  it('does not publish while settings are not saved', async () => {
    const { user, sent } = await open()

    await user.selectOptions(select(mode.label), 'dark')
    await user.click(button(publication.publish))

    expect(button(publication.publish)).toHaveAttribute('aria-disabled', 'true')
    expect(button(publication.publish)).toHaveAccessibleDescription(publication.saveFirst)
    expect(sent(PUBLISH)).toEqual([])
  })

  it('lists what is missing, each with a link to the profile', async () => {
    const { user, address } = await open(
      {},
      {
        [PUBLISH]: () =>
          Response.json({ error: 'no', missing: ['displayName', 'headline'] }, { status: 409 }),
        'GET /api/portfolio/profile': deferred().reply,
      },
    )

    await user.click(button(publication.publish))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(publication.missing)
    const links = within(alert).getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      [publication.missingFields.displayName, '/profile'],
      [publication.missingFields.headline, '/profile'],
    ])

    await user.click(links[0])

    expect(address()).toBe('/profile')
  })

  it('reports a failure to publish', async () => {
    const { user } = await open({}, { [PUBLISH]: status(500) })

    await user.click(button(publication.publish))

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.server)
    expect(button(publication.publish)).toHaveAttribute('aria-disabled', 'false')
  })

  it('copies the link and records the copy', async () => {
    const { user, sent } = await open({ status: 'published' })
    expect(sent(LINK_COPY)).toEqual([])

    await user.click(button(publication.copy))

    expect(await screen.findByText(publication.copied)).toBeInTheDocument()
    await expect(navigator.clipboard.readText()).resolves.toBe(PORTFOLIO.url)
    expect(sent(LINK_COPY)).toEqual([undefined])
  })

  it.each([
    ['fails', status(500)],
    ['is cut', offline],
    ['never answers', deferred().reply],
  ])('copies the link when recording the copy %s', async (_, reply) => {
    const { user, sent } = await open({ status: 'published' }, { [LINK_COPY]: reply })

    await user.click(button(publication.copy))
    await settle()

    expect(screen.getByText(publication.copied)).toBeInTheDocument()
    await expect(navigator.clipboard.readText()).resolves.toBe(PORTFOLIO.url)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(sent(LINK_COPY)).toHaveLength(1)
  })

  it('says when the link cannot be copied, and still records the click', async () => {
    const { user, sent } = await open({ status: 'published' })
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refused'))

    await user.click(button(publication.copy))

    expect(await screen.findByText(publication.copyFailed)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: PORTFOLIO.url })).toBeInTheDocument()
    expect(sent(LINK_COPY)).toHaveLength(1)
  })

  it('unpublishes only after a confirmation', async () => {
    const { user, sent } = await open(
      { status: 'published' },
      { [UNPUBLISH]: answer({ status: 'draft' }) },
    )

    await user.click(button(publication.unpublish))
    const dialog = screen.getByRole('alertdialog', { name: publication.unpublishTitle })
    expect(dialog).toHaveAccessibleDescription(publication.unpublishWarning)
    await user.click(within(dialog).getByRole('button', { name: publication.cancel }))

    expect(sent(UNPUBLISH)).toEqual([])
    await waitFor(() => expect(button(publication.unpublish)).toHaveFocus())

    await user.click(button(publication.unpublish))
    await user.click(button(publication.confirmUnpublish))

    expect(await screen.findByText(publication.draft)).toBeInTheDocument()
    await settle()
    expect(heading()).toHaveFocus()
    expect(sent(UNPUBLISH)).toHaveLength(1)
  })

  it('shows a suspension without any preview or publication', async () => {
    const { user, calls } = await open({ status: 'suspended' })

    expect(screen.getByText(publication.suspended)).toBeInTheDocument()
    expect(screen.getByText(preview.suspended)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: publication.publish })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: publication.unpublish })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: preview.reload })).not.toBeInTheDocument()
    await user.selectOptions(select(mode.label), 'dark')
    await settle()

    expect(calls).not.toContain(PREVIEW)
    expect(frame()).not.toBeInTheDocument()
  })

  it('gives the reason of a suspension as plain text', async () => {
    const reason = `Contenu signalé <b>trois fois</b>.\n${'a'.repeat(80)}`
    await open({ status: 'suspended', suspensionReason: reason })

    const shown = screen.getByText((_, element) => element?.textContent === reason)
    expect(shown).toHaveClass('whitespace-pre-wrap', 'wrap-anywhere')
    expect(shown.parentElement).toHaveTextContent(publication.suspensionReason)
  })

  it.each([
    ['null', { suspensionReason: null }],
    ['empty', { suspensionReason: '' }],
    ['absent', {}],
  ])('shows a suspension whose reason is %s without one', async (_, changes) => {
    await open({ status: 'suspended', ...changes })

    expect(screen.getByText(publication.suspended)).toBeInTheDocument()
    expect(
      screen.queryByText(publication.suspensionReason, { exact: false }),
    ).not.toBeInTheDocument()
  })

  it('shows a suspension that happened meanwhile', async () => {
    const { user, replies } = await open({}, { [PUBLISH]: status(403) })

    replies[PORTFOLIO_CALL] = answer({ status: 'suspended' })
    await user.click(button(publication.publish))

    expect(await screen.findByText(publication.suspended)).toBeInTheDocument()
    expect(heading()).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a refusal that is not a suspension', async () => {
    const { user } = await open({}, { [PUBLISH]: status(403) })

    await user.click(button(publication.publish))

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.apiErrors.forbidden)
  })

  it('learns of a suspension from the preview', async () => {
    const { user, replies } = await open()
    await waitFor(() => expect(frame()).toBeInTheDocument())

    replies[PREVIEW] = status(404)
    replies[PORTFOLIO_CALL] = answer({ status: 'suspended' })
    await user.click(button(preview.reload))

    expect(await screen.findByText(preview.suspended)).toBeInTheDocument()
    expect(screen.getByText(publication.suspended)).toBeInTheDocument()
  })
})
