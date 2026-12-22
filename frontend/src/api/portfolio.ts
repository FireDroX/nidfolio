import { ApiError, apiRequest } from './client'

export interface Template {
  slug: string
  name: string
}

export interface Portfolio {
  username: string
  status: 'draft' | 'published' | 'suspended'
  displayName: string
  headline: Partial<Record<string, string>>
  defaultLocale: string
  url: string
  template: Template
}

export type UsernameStatus = 'available' | 'invalid' | 'reserved' | 'taken'

export async function getPortfolio(signal?: AbortSignal): Promise<Portfolio | null> {
  try {
    return await apiRequest<Portfolio>('/api/portfolio', { signal })
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'notFound') {
      return null
    }
    throw error
  }
}

export function checkUsername(
  username: string,
  signal: AbortSignal,
): Promise<{ status: UsernameStatus }> {
  return apiRequest(
    `/api/portfolio/username-availability?username=${encodeURIComponent(username)}`,
    { signal },
  )
}

export function getTemplates(signal: AbortSignal): Promise<Template[]> {
  return apiRequest<Template[]>('/api/templates', { signal })
}

export function createPortfolio(body: { username: string; template: string }): Promise<Portfolio> {
  return apiRequest<Portfolio>('/api/portfolio', { method: 'POST', body })
}
