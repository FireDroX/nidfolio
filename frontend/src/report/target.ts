import { PROJECT_SLUG_MAX, PROJECT_SLUG_PATTERN } from '#api/projects'
import { portfolioAddress } from '../config'

const USERNAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/

export interface ReportTarget {
  portfolio: string
  project: string | null
  address: string
}

export function readReportTarget(params: URLSearchParams): ReportTarget | null {
  const portfolio = params.get('portfolio')
  const project = params.get('project')
  if (
    portfolio === null ||
    !USERNAME_PATTERN.test(portfolio) ||
    (project !== null &&
      (project.length > PROJECT_SLUG_MAX || !PROJECT_SLUG_PATTERN.test(project)))
  ) {
    return null
  }
  const address = portfolioAddress(portfolio)
  return {
    portfolio,
    project,
    address: project === null ? address : `${address}/projects/${project}`,
  }
}
