import type { Portfolio } from '#api/portfolio'

export function aboutPreviewPage(portfolio: Portfolio | null) {
  return portfolio?.config.pages?.about === false ? '' : '/about'
}
