import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { useReportChallenge } from '#hooks/useReportChallenge'
import { cn } from '#lib/utils'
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
      <div className="relative w-full">
        <div ref={containerRef} className={cn('w-full', !failed && 'min-h-[65px]')} />
        {!ready && !failed && (
          <p role="status" className="absolute inset-x-0 top-0 text-sm text-muted-foreground">
            {texts.loading}
          </p>
        )}
      </div>
      {failed && (
        <>
          <Alert variant="destructive">{texts.failed}</Alert>
          <Button type="button" variant="outline" onClick={retry}>
            {texts.retry}
          </Button>
        </>
      )}
    </div>
  )
}
