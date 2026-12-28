import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Portfolio } from '#api/portfolio'
import { PREVIEW_DEBOUNCE_MS } from '#hooks/usePreview'
import { PortfolioContext } from '../../portfolio/portfolio-context'
import { PORTFOLIO, stubApi } from '../../test/api'
import { texts } from '../../texts'
import { SitePreview } from './SitePreview'

const PREVIEW = 'POST /api/portfolio/preview'
const FRAME_URL = 'https://sites.example.test/_preview/one'

const labels = texts.preview

type Props = ComponentProps<typeof SitePreview>

function open(props: Props = {}, changes: Partial<Portfolio> = {}) {
  const api = stubApi({
    [PREVIEW]: () =>
      Response.json(
        { url: FRAME_URL, expiresAt: new Date(Date.now() + 900_000).toISOString() },
        { status: 201 },
      ),
  })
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

  it('loads the frame again on a new revision, without another preview', async () => {
    const { calls, change } = open()
    const first = await frame()

    vi.useFakeTimers({ shouldAdvanceTime: true })
    change({ revision: 1 })

    const second = await frame()
    expect(second).not.toBe(first)
    expect(second).toHaveAttribute('src', FRAME_URL)
    await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS))
    expect(calls).toEqual([PREVIEW])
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
