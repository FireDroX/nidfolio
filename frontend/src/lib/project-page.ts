import type { Portfolio } from '#api/portfolio'
import type { Project } from '#api/projects'

export function missingPageReason(portfolio: Portfolio | null, project: Project) {
  if (portfolio?.status === 'suspended') {
    return 'suspended'
  }
  if (!project.published) {
    return 'hidden'
  }
  return portfolio?.config.pages?.projects === false ? 'pageHidden' : undefined
}
