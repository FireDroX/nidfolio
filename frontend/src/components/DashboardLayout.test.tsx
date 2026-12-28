import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { account, stubApi } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

const ME = 'GET /api/auth/me'

const menuButton = () => screen.getByRole('button', { name: texts.layout.menu })
const panel = () => document.getElementById(menuButton().getAttribute('aria-controls')!)!
const main = () => screen.getByRole('main')
const link = (name: string) => within(panel()).getByRole('link', { name })
const feedbackButton = () => screen.getByRole('button', { name: texts.feedback.open })

function expectMenu(open: boolean) {
  expect(menuButton()).toHaveAttribute('aria-expanded', String(open))
  expect(main().hasAttribute('inert')).toBe(open)
}

async function openMenu() {
  stubApi({ [ME]: account })
  const app = renderApp('/account')
  await screen.findByRole('heading', { name: texts.account.title })
  expectMenu(false)
  await userEvent.click(menuButton())
  expectMenu(true)
  return app
}

describe('DashboardLayout', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens and closes the panel with the menu button', async () => {
    await openMenu()

    expect(panel()).toContainElement(
      screen.getByRole('navigation', { name: texts.layout.navigation }),
    )
    await userEvent.click(menuButton())

    expectMenu(false)
  })

  it('closes on Escape and gives the focus back to the menu button', async () => {
    await openMenu()
    link(texts.layout.profile).focus()

    await userEvent.keyboard('{Escape}')

    expectMenu(false)
    expect(menuButton()).toHaveFocus()
  })

  it('closes on Escape when the focus has left the layout', async () => {
    await openMenu()
    menuButton().blur()
    expect(document.body).toHaveFocus()

    await userEvent.keyboard('{Escape}')

    expectMenu(false)
    expect(menuButton()).toHaveFocus()
  })

  it('closes when a link is followed and focuses the content', async () => {
    const { address } = await openMenu()

    await userEvent.click(link(texts.layout.home))

    await screen.findByRole('heading', { name: texts.home.heading })
    expect(address()).toBe('/')
    expectMenu(false)
    expect(main()).toHaveFocus()
  })

  it('closes on the link of the current page and focuses the menu button', async () => {
    const { address } = await openMenu()

    await userEvent.click(link(texts.layout.account))

    expect(address()).toBe('/account')
    expectMenu(false)
    expect(menuButton()).toHaveFocus()
  })

  it('closes before the skip link focuses the content', async () => {
    await openMenu()
    const inertOnFocus: boolean[] = []
    main().addEventListener('focus', () => inertOnFocus.push(main().hasAttribute('inert')))

    await userEvent.click(screen.getByRole('link', { name: texts.layout.skipToContent }))

    expectMenu(false)
    expect(main()).toHaveFocus()
    expect(inertOnFocus).toEqual([false])
  })

  it('leaves Escape to the feedback dialog opened from the menu', async () => {
    await openMenu()
    await userEvent.click(feedbackButton())
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expectMenu(true)
    expect(feedbackButton()).toHaveFocus()
  })

  it.each([
    ['closes', 'the menu button is gone', null, false],
    ['stays open', 'the menu button is still there', document.body, true],
  ])('%s on resize when %s', async (_, __, offsetParent, open) => {
    await openMenu()
    Object.defineProperty(menuButton(), 'offsetParent', { get: () => offsetParent })

    fireEvent(window, new Event('resize'))

    expectMenu(open)
  })
})
