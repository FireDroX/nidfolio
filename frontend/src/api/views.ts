import { apiRequest } from './client'

export interface RecentViews {
  days: number
  total: number
}

export function getRecentViews(signal: AbortSignal): Promise<RecentViews> {
  return apiRequest<RecentViews>('/api/portfolio/views', { signal })
}
