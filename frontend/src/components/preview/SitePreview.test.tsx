import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Portfolio } from '#api/portfolio'
import { PREVIEW_DEBOUNCE_MS } from '#hooks/usePreview'
import { PortfolioContext } from '../../portfolio/portfolio-context'
import { PORTFOLIO, status, stubApi, type Reply } from '../../test/api'
import { texts } from '../../texts'
import { SitePreview } from './SitePreview'

const PREVIEW = 'POST /api/portfolio/preview'
const FRAME_URL = 'https://sites.example.test/_preview/one'
const NEXT_URL = 'https://sites.example.test/_preview/two'
const TTL = 900_000

const labels = texts.preview

type Props = ComponentProps<typeof SitePreview>

const previewOf =
  (url: string): Reply =>
  () =>
    Response.json({ url, expiresAt: new Date(Date.now() + TTL).toISOString() }, { status: 201 })

function open(props: Props = {}, changes: Partial<Portfolio> = {}) {
  const api = stubApi({ [PREVIEW]: previewOf(FRAME_URL) })
  const portfolio = { ...(PORTFOLIO as Portfolio), ...changes }
  const tree = (current: Props) => (
    <PortfolioContext
      value={{ portfolio, setPortfolio: () => undefined, reload: async () => portfolio }}
    >
      <SitePreview {...current} />
    </PortfolioContext>
  )
  const view = render(tree(props))
  const change = (next: Props) => view.rerender(tree(next))
  return { ...api, change, user: userEvent.setup() }
}

const frame = () => screen.findByTitle<HTMLIFrameElement>(labels.frame)
const device = (name: 'desktop' | 'mobile') =>
  screen.getByRole('button', { name: labels.devices[name] })
const pressed = () =>
  (['desktop', 'mobile'] as const).filter(
    (name) => device(name).getAttribute('aria-pressed') === 'true',
  )
const openLink = () => screen.getByRole('link', { name: texts.legal.newTab(labels.open) })
const currentFrame = () => screen.getByTitle<HTMLIFrameElement>(labels.frame)
const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
const resizeTo = (width: number) =>
  act(() => {
    vi.stubGlobal('innerWidth', width)
    window.dispatchEvent(new Event('resize'))
  })

describe('SitePreview', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows the saved settings on a computer on a wide screen', async () => {
    const { bodies } = open()

    expect(await frame()).toHaveAttribute('src', FRAME_URL)
    expect(pressed()).toEqual(['desktop'])
    expect(screen.getByText('sites.example.test/ada')).toBeInTheDocument()
    expect(bodies).toEqual([{ template: 'minimal', config: { version: 1 } }])
    expect(screen.queryByRole('button', { name: labels.show })).not.toBeInTheDocument()
  })

  it('starts with the device asked for', async () => {
    open({ defaultDevice: 'mobile' })

    await frame()

    expect(pressed()).toEqual(['mobile'])
  })

  it('starts on a phone on a narrow screen, until the user chooses', async () => {
    vi.stubGlobal('innerWidth', 390)
    const { user } = open({ defaultDevice: 'desktop' })
    await frame()
    expect(pressed()).toEqual(['mobile'])

    resizeTo(900)
    expect(pressed()).toEqual(['desktop'])

    await user.click(device('desktop'))
    resizeTo(390)
    expect(pressed()).toEqual(['desktop'])
  })

  it('keeps the frame within the height of the window', async () => {
    vi.stubGlobal('innerHeight', 590)
    open()

    expect(await frame()).toHaveStyle({ transform: 'scale(0.525)' })
  })

  it('opens the page asked for, in the frame, in a new tab and in the address bar', async () => {
    open({ page: '/about' })

    expect(await frame()).toHaveAttribute('src', `${FRAME_URL}/about`)
    expect(openLink()).toHaveAttribute('href', `${FRAME_URL}/about`)
    expect(openLink()).toHaveAttribute('target', '_blank')
    expect(openLink()).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('sites.example.test/ada/about')).toBeInTheDocument()
  })

  it.each([
    ['draft', 'saved', `${labels.status.draft} ${labels.follows.saved}`],
    ['published', 'unsaved', `${labels.status.published} ${labels.follows.unsaved}`],
  ] as const)('tells that a %s portfolio follows %s changes', async (status, follows, note) => {
    open({ follows }, { status })

    await frame()

    expect(screen.getByText(note)).toBeInTheDocument()
  })

  it('asks for nothing while collapsed on a narrow screen', async () => {
    vi.stubGlobal('innerWidth', 390)
    const { calls, user } = open({ collapsible: true })
    await settle()

    const toggle = screen.getByRole('button', { name: labels.show })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('button')).toEqual([toggle])
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(calls).toEqual([])

    await user.click(toggle)

    expect(await frame()).toBeInTheDocument()
    expect(toggle).toHaveAccessibleName(labels.hide)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toContainElement(
      screen.getByRole('heading', { name: labels.heading }),
    )
    expect(calls).toEqual([PREVIEW])

    await user.click(toggle)

    expect(screen.queryByTitle(labels.frame)).not.toBeInTheDocument()
  })

  it('cannot be collapsed on a wide screen', async () => {
    open({ collapsible: true })

    expect(await frame()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: labels.show })).not.toBeInTheDocument()
  })

  async function openWithFakeTimers(props: Props = {}) {
    vi.useFakeTimers()
    const page = open(props)
    await advance()
    return page
  }

  it('asks for a new preview on a new revision, keeping the frame until it arrives', async () => {
    const { calls, replies, change } = await openWithFakeTimers()
    const first = currentFrame()
    replies[PREVIEW] = previewOf(NEXT_URL)

    change({ revision: 1 })
    await advance(PREVIEW_DEBOUNCE_MS - 1)

    expect(currentFrame()).toBe(first)
    expect(first).toHaveAttribute('src', FRAME_URL)
    expect(screen.getByRole('status')).toHaveTextContent(labels.updating)
    expect(calls).toEqual([PREVIEW])

    await advance(1)

    expect(calls).toEqual([PREVIEW, PREVIEW])
    expect(currentFrame()).not.toBe(first)
    expect(currentFrame()).toHaveAttribute('src', NEXT_URL)
    expect(openLink()).toHaveAttribute('href', NEXT_URL)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows a new preview after a save that follows the expiry', async () => {
    const { replies, change } = await openWithFakeTimers()
    await advance(TTL)
    expect(screen.getByText(labels.expired)).toBeInTheDocument()
    replies[PREVIEW] = previewOf(NEXT_URL)

    change({ revision: 1 })
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(screen.queryByText(labels.expired)).not.toBeInTheDocument()
    expect(currentFrame()).toHaveAttribute('src', NEXT_URL)
  })

  it('asks once for several quick revisions', async () => {
    const { calls, replies, change } = await openWithFakeTimers()
    replies[PREVIEW] = previewOf(NEXT_URL)

    for (const revision of [1, 2, 3]) {
      change({ revision })
      await advance(PREVIEW_DEBOUNCE_MS - 1)
    }
    expect(calls).toEqual([PREVIEW])

    await advance(1)

    expect(calls).toEqual([PREVIEW, PREVIEW])
    expect(currentFrame()).toHaveAttribute('src', NEXT_URL)
  })

  it('asks once, when opened again, for revisions made while collapsed', async () => {
    vi.stubGlobal('innerWidth', 390)
    vi.useFakeTimers()
    const { calls, replies, change } = open({ collapsible: true })
    const toggle = screen.getByRole('button', { name: labels.show })
    fireEvent.click(toggle)
    await advance()
    fireEvent.click(toggle)
    replies[PREVIEW] = previewOf(NEXT_URL)

    change({ collapsible: true, revision: 1 })
    change({ collapsible: true, revision: 2 })
    await advance(TTL)

    expect(calls).toEqual([PREVIEW])

    fireEvent.click(toggle)
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(calls).toEqual([PREVIEW, PREVIEW])
    expect(currentFrame()).toHaveAttribute('src', NEXT_URL)
  })

  it('says why the preview after a save failed, keeping the frame', async () => {
    const { replies, change } = await openWithFakeTimers()
    const first = currentFrame()
    replies[PREVIEW] = status(500)

    change({ revision: 1 })
    await advance(PREVIEW_DEBOUNCE_MS)

    expect(screen.getByRole('alert')).toHaveTextContent(
      `${labels.failed} ${texts.apiErrors.server}`,
    )
    expect(currentFrame()).toBe(first)
  })

  it('asks for no preview of a suspended portfolio', async () => {
    const { calls } = open({}, { status: 'suspended' })
    await settle()

    expect(screen.getByRole('heading', { name: labels.heading })).toBeInTheDocument()
    expect(screen.getByText(labels.suspended)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(calls).toEqual([])
  })
})
