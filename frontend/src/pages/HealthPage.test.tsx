import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HealthPage } from './HealthPage'

describe('HealthPage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows that the API answers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: 'ok' }))
    vi.stubGlobal('fetch', fetchMock)
    render(<HealthPage />)

    expect(await screen.findByText('API joignable')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/health')
  })

  it('reports a failure and lets the user retry', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValue(Response.json({ status: 'ok' }))
    vi.stubGlobal('fetch', fetchMock)
    render(<HealthPage />)

    expect(await screen.findByText('API injoignable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Vérifier à nouveau' }))
    expect(await screen.findByText('API joignable')).toBeInTheDocument()
  })
})
