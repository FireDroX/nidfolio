import { useRef, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { Alert } from '#components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#components/ui/alert-dialog'
import { Button } from '#components/ui/button'
import { apiErrorText } from '#lib/api-error-text'

interface RemoveImageDialogProps {
  labels: {
    remove: string
    removeTitle: string
    removeWarning: string
    removeConfirm: string
    removing: string
    cancel: string
    inProgress: string
    notRemoved: string
  }
  present: boolean
  disabled: boolean
  remove: () => Promise<void>
  onRemoved: () => void
  focusAfterRemoval: () => void
}

export function RemoveImageDialog({
  labels,
  present,
  disabled,
  remove,
  onRemoved,
  focusAfterRemoval,
}: RemoveImageDialogProps) {
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<ApiError>()
  const sending = useRef(false)
  const removed = useRef(false)

  const changeOpen = (next: boolean) => {
    if (sending.current) {
      return
    }
    if (next) {
      setError(undefined)
    }
    setOpen(next)
  }

  const confirm = async () => {
    if (sending.current) {
      return
    }
    sending.current = true
    setRemoving(true)
    setError(undefined)
    try {
      await remove()
      removed.current = true
      setOpen(false)
      onRemoved()
    } catch (failure) {
      setError(asApiError(failure))
    } finally {
      sending.current = false
      setRemoving(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      {present && (
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="destructive"
            className="h-10 self-start"
            disabled={disabled}
          >
            {labels.remove}
          </Button>
        </AlertDialogTrigger>
      )}
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          if (removed.current) {
            removed.current = false
            event.preventDefault()
            focusAfterRemoval()
          }
        }}
      >
        <AlertDialogTitle>{labels.removeTitle}</AlertDialogTitle>
        <AlertDialogDescription>{labels.removeWarning}</AlertDialogDescription>
        {error && (
          <Alert variant="destructive">
            {error.status === 409
              ? labels.inProgress
              : `${labels.notRemoved} ${apiErrorText(error)}`}
          </Alert>
        )}
        <p role="status" className="text-sm text-muted-foreground empty:sr-only">
          {removing && labels.removing}
        </p>
        <div className="flex flex-wrap justify-between gap-3">
          <AlertDialogCancel asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 aria-disabled:opacity-50"
              aria-disabled={removing}
            >
              {labels.cancel}
            </Button>
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            className="h-10 aria-disabled:opacity-50"
            aria-disabled={removing}
            onClick={confirm}
          >
            {labels.removeConfirm}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
