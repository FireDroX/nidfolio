import { useId, useRef, useState } from 'react'
import { resolveReport, type Report, type ReportOutcome } from '#api/admin'
import { asApiError } from '#api/client'
import { Alert } from '#components/ui/alert'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { actionErrorText } from '#lib/action-error-text'
import { texts } from '../../texts'
import { LiftDialog } from './LiftDialog'
import type { ReportActions } from './report-actions'
import { ReportTarget } from './ReportTarget'
import { SuspendDialog } from './SuspendDialog'

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

function Moment({ date }: { date: string }) {
  return <time dateTime={date}>{DATE_FORMAT.format(new Date(date))}</time>
}

export function ReportItem({ report, actions }: { report: Report; actions: ReportActions }) {
  const [expanded, setExpanded] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string>()
  const busy = useRef(false)
  const headingId = useId()
  const detailId = useId()
  const labels = texts.admin
  const { portfolio, project, status, targetReports, reporterEmail, resolvedAt } = report
  const open = status === 'open'

  const classify = async (outcome: ReportOutcome) => {
    if (busy.current) {
      return
    }
    busy.current = true
    setSending(true)
    setFailure(undefined)
    actions.start()
    try {
      const saved = await resolveReport(report.id, outcome)
      actions.done(
        (other) => (other.id === saved.id ? saved : other),
        saved.status === outcome
          ? labels.classified[outcome]
          : labels.handledElsewhere(labels.statuses[saved.status]),
      )
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.kind === 'notFound') {
        actions.gone(labels.reportGone)
      } else {
        setFailure(actionErrorText(apiError))
      }
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  return (
    <li
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-2 rounded-lg border p-3 wrap-anywhere"
    >
      <h2 id={headingId} className="font-semibold">
        {labels.reasons[report.reason]} · <bdi>@{portfolio.username}</bdi>
      </h2>
      {project && (
        <p>
          {labels.project} <bdi>{project.title}</bdi>
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        <Moment date={report.createdAt} />
      </p>
      <p className="text-sm">
        {targetReports === null
          ? labels.unknownTargetReports
          : labels.targetReports(targetReports)}
      </p>
      <p className="flex flex-wrap gap-2">
        {!open && <Badge variant="secondary">{labels.statuses[status]}</Badge>}
        {portfolio.deleted || portfolio.status === null ? (
          <Badge variant="outline">{labels.portfolioDeleted}</Badge>
        ) : (
          <Badge variant={portfolio.status === 'suspended' ? 'destructive' : 'outline'}>
            {labels.portfolioStatuses[portfolio.status]}
          </Badge>
        )}
        {project?.deleted && <Badge variant="outline">{labels.projectDeleted}</Badge>}
      </p>
      <Button
        type="button"
        variant="outline"
        className="h-10 self-start"
        aria-expanded={expanded}
        aria-controls={detailId}
        aria-describedby={headingId}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? labels.hide : labels.show}
      </Button>
      <div id={detailId} hidden={!expanded} className="flex min-w-0 flex-col gap-3 border-t pt-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">{labels.message}</h3>
          {report.message ? (
            <p dir="auto" className="whitespace-pre-wrap">
              {report.message}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{labels.noMessage}</p>
          )}
        </div>
        {reporterEmail !== undefined && (
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">{labels.email}</h3>
            {reporterEmail ? (
              <p dir="auto">{reporterEmail}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{labels.noEmail}</p>
            )}
          </div>
        )}
        {resolvedAt && (
          <p className="text-sm">
            {labels.resolvedOn} <Moment date={resolvedAt} />
          </p>
        )}
        <ReportTarget report={report} />
        <div className="flex flex-wrap gap-2">
          {open && (
            <>
              <Button
                type="button"
                variant="outline"
                className="h-10 aria-disabled:opacity-50"
                aria-disabled={sending}
                onClick={() => classify('dismissed')}
              >
                {labels.dismiss}
              </Button>
              <Button
                type="button"
                className="h-10 aria-disabled:opacity-50"
                aria-disabled={sending}
                onClick={() => classify('actioned')}
              >
                {labels.markActioned}
              </Button>
            </>
          )}
          {!portfolio.deleted &&
            portfolio.id !== null &&
            (portfolio.status === 'suspended' ? (
              <LiftDialog
                portfolioId={portfolio.id}
                username={portfolio.username}
                actions={actions}
              />
            ) : (
              <SuspendDialog
                portfolioId={portfolio.id}
                username={portfolio.username}
                reportOpen={open}
                actions={actions}
              />
            ))}
        </div>
        <p role="status" className="text-sm text-muted-foreground empty:sr-only">
          {sending && labels.sending}
        </p>
        {failure && <Alert variant="destructive">{failure}</Alert>}
      </div>
    </li>
  )
}
