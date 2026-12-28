import { Download } from 'lucide-react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { ExportState } from '#hooks/useAccountExport'
import { formatBytes } from '#lib/format-bytes'
import { texts } from '../../texts'

interface AccountExportProps {
  state: ExportState
  disabled?: boolean
  onStart: () => void
}

export function AccountExport({ state, disabled = false, onStart }: AccountExportProps) {
  const labels = texts.account.export
  const running = state.status === 'running'

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        type="button"
        variant="outline"
        className="h-10 aria-disabled:opacity-50"
        aria-disabled={running || disabled}
        onClick={() => {
          if (!disabled) {
            onStart()
          }
        }}
      >
        <Download aria-hidden="true" />
        {state.status === 'failed' ? texts.common.retry : labels.start}
      </Button>
      <p aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground empty:sr-only">
        {running && labels.running}
        {state.status === 'done' && labels.done}
      </p>
      {running && (
        <>
          <div
            role="progressbar"
            aria-label={labels.progress}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full animate-pulse bg-primary motion-reduce:animate-none" />
          </div>
          <p className="text-sm text-muted-foreground">
            {labels.received(formatBytes(state.receivedBytes))}
          </p>
        </>
      )}
      {state.status === 'failed' &&
        (state.error.status === 409 ? (
          <Alert variant="destructive">{labels.inProgress}</Alert>
        ) : (
          <ApiErrorMessage error={state.error} prefix={labels.failed} />
        ))}
    </div>
  )
}
