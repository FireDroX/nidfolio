import { getAccount } from './auth'
import { ApiError, apiRequest, asApiError, type RequestOptions } from './client'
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

export interface AdminList<Item> {
  items: Item[]
  total: number
  page: number
  pageSize: number
}

export type ReportPage = AdminList<Report>

export type FeedbackStatus = 'open' | 'resolved'

export interface Feedback {
  id: number
  page: string
  message: string
  browser: string | null
  system: string | null
  status: FeedbackStatus
  createdAt: string
  resolvedAt: string | null
  author: { username: string | null; email: string }
}

export interface Suspension {
  id: number
  username: string
  status: Portfolio['status']
  suspensionReason: string | null
}

export interface Milestones {
  accounts: number
  published: number
  publishedUndated: number
  medianSecondsToPublish: number | null
  linkCopied: number
  medianSecondsToLinkCopy: number | null
}

export interface AiUsage {
  imports: number
  maxImports: number
  neurons: number
  maxNeurons: number
}

export class AdminRoleLostError extends ApiError {
  constructor() {
    super('notFound', 404)
  }
}

async function adminRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await apiRequest<T>(path, options)
  } catch (error) {
    if (asApiError(error).kind !== 'notFound') {
      throw error
    }
    const { role } = await getAccount(options.signal)
    if (role !== 'admin') {
      throw new AdminRoleLostError()
    }
    return apiRequest<T>(path, options)
  }
}

const suspensionPath = (portfolioId: number) => `/api/admin/portfolios/${portfolioId}/suspension`

function listPath(path: string, status: string | undefined, page: number) {
  const query = new URLSearchParams(status ? { status } : undefined)
  query.set('page', String(page))
  return `${path}?${query}`
}

export function getReports(
  { status, page }: { status?: ReportStatus; page: number },
  signal?: AbortSignal,
): Promise<ReportPage> {
  return adminRequest<ReportPage>(listPath('/api/admin/reports', status, page), { signal })
}

export function resolveReport(id: number, outcome: ReportOutcome): Promise<Report> {
  return adminRequest<Report>(`/api/admin/reports/${id}/resolve`, {
    method: 'POST',
    body: { outcome },
  })
}

export function suspendPortfolio(portfolioId: number, reason: string): Promise<Suspension> {
  return adminRequest<Suspension>(suspensionPath(portfolioId), { method: 'PUT', body: { reason } })
}

export function liftSuspension(portfolioId: number): Promise<Suspension> {
  return adminRequest<Suspension>(suspensionPath(portfolioId), { method: 'DELETE' })
}

export function getFeedback(
  { status, page }: { status?: FeedbackStatus; page: number },
  signal?: AbortSignal,
): Promise<AdminList<Feedback>> {
  return adminRequest(listPath('/api/admin/feedback', status, page), { signal })
}

export function resolveFeedback(id: number): Promise<Feedback> {
  return adminRequest<Feedback>(`/api/admin/feedback/${id}/resolve`, { method: 'POST' })
}

export function getMilestones(signal?: AbortSignal): Promise<Milestones> {
  return adminRequest<Milestones>('/api/admin/milestones', { signal })
}

export function getAiUsage(signal?: AbortSignal): Promise<{ usage: AiUsage | null }> {
  return adminRequest('/api/admin/ai-usage', { signal })
}
