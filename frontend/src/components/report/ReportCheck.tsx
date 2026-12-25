import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { useReportChallenge } from '#hooks/useReportChallenge'
import type { ReportTexts } from '../../report/texts'

export function ReportCheck({
  challenge: { containerRef, ready, failed, retry },
  texts,
}: {
  challenge: ReturnType<typeof useReportChallenge>
  texts: ReportTexts['check']
}) {
  return (
    <div role="group" aria-label={texts.label} className="flex min-w-0 flex-col items-start gap-2">
      {!ready && !failed && (
        <p role="status" className="text-sm text-muted-foreground">
          {texts.loading}
        </p>
      )}
      <div ref={containerRef} className="w-full" />
      {failed && (
        <>
          <Alert variant="destructive">{texts.failed}</Alert>
          <Button type="button" variant="outline" className="h-10" onClick={retry}>
            {texts.retry}
          </Button>
        </>
      )}
    </div>
  )
}
