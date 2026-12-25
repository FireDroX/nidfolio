import { useCallback, useLayoutEffect, useRef } from 'react'
import { Button } from '#components/ui/button'
import type { UploadState } from '#hooks/useUpload'
import { formatBytes } from '#lib/format-bytes'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

interface UploadProgressProps {
  state: UploadState
  onCancel: () => void
  onCancelGone: () => void
}

export function UploadProgress({ state, onCancel, onCancelGone }: UploadProgressProps) {
  const labels = texts.projects.bundle
  const latestGone = useRef(onCancelGone)
  const percent =
    state.phase === 'sending' && state.total > 0 ? Math.round((state.sent / state.total) * 100) : 0
  const sending = state.phase === 'sending'

  useLayoutEffect(() => {
    latestGone.current = onCancelGone
  })

  const keepFocus = useCallback(
    (button: HTMLButtonElement | null) => () => {
      if (document.activeElement === button) {
        latestGone.current()
      }
    },
    [],
  )

  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-sm font-medium empty:sr-only">
        {state.phase !== 'idle' && labels[state.phase]}
      </p>
      {state.phase !== 'idle' && (
        <>
          <div
            role="progressbar"
            aria-label={labels.progress}
            aria-valuemin={sending ? 0 : undefined}
            aria-valuemax={sending ? 100 : undefined}
            aria-valuenow={sending ? percent : undefined}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn('h-full bg-primary', !sending && 'animate-pulse motion-reduce:animate-none')}
              style={sending ? { width: `${percent}%` } : undefined}
            />
          </div>
          {state.phase === 'sending' && state.total > 0 && (
            <p className="text-sm text-muted-foreground">
              {labels.amount(formatBytes(state.sent, 1024), formatBytes(state.total, 1024))}
            </p>
          )}
          <Button
            ref={keepFocus}
            type="button"
            variant="outline"
            className="h-10 self-start aria-disabled:opacity-50"
            aria-disabled={state.phase === 'cancelling'}
            onClick={onCancel}
          >
            {labels.cancel}
          </Button>
        </>
      )}
    </div>
  )
}
