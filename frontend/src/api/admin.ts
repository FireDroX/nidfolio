import { apiRequest } from './client'
import type { Portfolio } from './portfolio'

export type ReportReason = 'phishing' | 'malware' | 'impersonation' | 'illegal' | 'other'
export type ReportStatus = 'open' | 'actioned' | 'dismissed'
export type ReportOutcome = Exclude<ReportStatus, 'open'>

export interface Report {
  id: number
  reason: ReportReason
  message: string | null
  status: ReportStatus
  createdAt: string
  resolvedAt: string | null
  portfolio: {
    id: number | null
    username: string
    status: Portfolio['status'] | null
    deleted: boolean
  }
  project: { id: number | null; slug: string; title: string; deleted: boolean } | null
  targetReports: number | null
  reporterEmail?: string | null
}

export interface ReportPage {
  items: Report[]
  total: number
  page: number
  pageSize: number
}

export interface Suspension {
  id: number
  username: string
  status: Portfolio['status']
  suspensionReason: string | null
}

const suspensionPath = (portfolioId: number) => `/api/admin/portfolios/${portfolioId}/suspension`

export function getReports(
  { status, page }: { status?: ReportStatus; page: number },
  signal?: AbortSignal,
): Promise<ReportPage> {
  const query = new URLSearchParams(status ? { status } : undefined)
  query.set('page', String(page))
  return apiRequest<ReportPage>(`/api/admin/reports?${query}`, { signal })
}

export function resolveReport(id: number, outcome: ReportOutcome): Promise<Report> {
  return apiRequest<Report>(`/api/admin/reports/${id}/resolve`, {
    method: 'POST',
    body: { outcome },
  })
}

export function suspendPortfolio(portfolioId: number, reason: string): Promise<Suspension> {
  return apiRequest<Suspension>(suspensionPath(portfolioId), { method: 'PUT', body: { reason } })
}

export function liftSuspension(portfolioId: number): Promise<Suspension> {
  return apiRequest<Suspension>(suspensionPath(portfolioId), { method: 'DELETE' })
}
