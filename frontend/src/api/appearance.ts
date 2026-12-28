import { apiRequest } from './client'
import type { Portfolio, PortfolioConfig } from './portfolio'

export interface AppearanceSettings {
  template: string
  config: PortfolioConfig
}

export interface Preview {
  url: string
  expiresAt: string
}

export function updateAppearance(settings: AppearanceSettings): Promise<Portfolio> {
  return apiRequest<Portfolio>('/api/portfolio/appearance', { method: 'PATCH', body: settings })
}

export function publish(): Promise<Portfolio> {
  return apiRequest<Portfolio>('/api/portfolio/publication', { method: 'PUT' })
}

export function unpublish(): Promise<Portfolio> {
  return apiRequest<Portfolio>('/api/portfolio/publication', { method: 'DELETE' })
}

export function recordLinkCopy(): Promise<void> {
  return apiRequest<void>('/api/portfolio/link-copy', { method: 'PUT' })
}

export function createPreview(
  settings?: AppearanceSettings,
  signal?: AbortSignal,
): Promise<Preview> {
  return apiRequest<Preview>('/api/portfolio/preview', {
    method: 'POST',
    body: settings,
    signal,
  })
}
