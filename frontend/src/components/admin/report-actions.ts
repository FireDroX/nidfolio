import type { Report, Suspension } from '#api/admin'

export interface ReportActions {
  start: () => void
  done: (update: (report: Report) => Report, message: string) => void
  gone: (message: string) => void
  focusNotice: () => void
}

export function withPortfolioStatus({ id, status }: Suspension) {
  return (report: Report): Report =>
    report.portfolio.id === id ? { ...report, portfolio: { ...report.portfolio, status } } : report
}
