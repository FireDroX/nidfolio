import { apiRequest } from './client'

export const REPORT_REASONS = [
  'phishing',
  'malware',
  'impersonation',
  'illegal',
  'other',
] as const
export const REPORT_MESSAGE_MAX = 1000
export const REPORT_EMAIL_MAX = 254

export type ReportReason = (typeof REPORT_REASONS)[number]

export interface NewReport {
  portfolio: string
  project: string | null
  reason: ReportReason
  message: string | null
  email: string | null
  turnstileToken: string
}

export function getReportChallenge(signal: AbortSignal): Promise<{ siteKey: string }> {
  return apiRequest<{ siteKey: string }>('/api/reports/challenge', { signal })
}

export function sendReport(report: NewReport): Promise<void> {
  return apiRequest<void>('/api/reports', { method: 'POST', body: report })
}
