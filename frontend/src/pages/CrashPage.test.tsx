import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { account, stubApi } from '../test/api'
import { renderApp } from '../test/app'
import { texts } from '../texts'

vi.mock('#components/DashboardLayout', () => ({
  DashboardLayout: () => {
    throw new Error('internal detail')
  },
}))

describe('CrashPage', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('replaces a crashed dashboard with a French screen that reloads', async () => {
    stubApi({ 'GET /api/auth/me': account })
    const { router } = renderApp('/account')

    expect(await screen.findByRole('heading', { name: texts.crash.title })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(texts.crash.message)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByText('Atelier')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/internal detail|Error|CrashPage\.test/)

    const navigate = vi.spyOn(router, 'navigate')
    await userEvent.click(screen.getByRole('button', { name: texts.crash.reload }))

    expect(navigate).toHaveBeenCalledWith(0)
  })
})
