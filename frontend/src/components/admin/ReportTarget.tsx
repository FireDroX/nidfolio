import type { Report } from '#api/admin'
import { portfolioAddress, projectAddress } from '../../config'
import { texts } from '../../texts'

function NewTabLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
    >
      {texts.legal.newTab(label)}
    </a>
  )
}

export function ReportTarget({ report }: { report: Report }) {
  const { portfolio, project } = report
  const labels = texts.admin

  if (portfolio.deleted || portfolio.status === null) {
    return <p className="text-sm">{labels.deletedTarget}</p>
  }
  if (portfolio.status !== 'published') {
    return <p className="text-sm">{labels.notVisible[portfolio.status]}</p>
  }
  return (
    <p className="flex flex-wrap gap-x-4 text-sm">
      {project && !project.deleted && (
        <NewTabLink
          href={projectAddress(portfolio.username, project.slug)}
          label={labels.viewProject}
        />
      )}
      <NewTabLink
        href={portfolioAddress(encodeURIComponent(portfolio.username))}
        label={labels.viewPortfolio}
      />
    </p>
  )
}
