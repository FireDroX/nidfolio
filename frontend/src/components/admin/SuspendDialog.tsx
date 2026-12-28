import { useRef, useState, type FormEvent } from 'react'
import { suspendPortfolio } from '#api/admin'
import { Field } from '#components/form/Field'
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
import { Textarea } from '#components/ui/textarea'
import { actionErrorText } from '#lib/action-error-text'
import { lengthError } from '#lib/length-error'
import { texts } from '../../texts'
import { withPortfolioStatus, type ReportActions } from './report-actions'
import { useModeration } from './useModeration'

const REASON_MAX = 500

interface SuspendDialogProps {
  portfolioId: number
  username: string
  reportOpen: boolean
  actions: ReportActions
}

export function SuspendDialog({ portfolioId, username, reportOpen, actions }: SuspendDialogProps) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const { open, changeOpen, sending, failure, send, onCloseAutoFocus } = useModeration(actions)
  const labels = texts.admin.suspend

  const openOrClose = (next: boolean) => {
    if (next) {
      setReason('')
      setMissing(false)
    }
    changeOpen(next)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const blank = !reason.trim()
    setMissing(blank)
    if (blank || lengthError(reason, REASON_MAX)) {
      input.current?.focus()
      return
    }
    void send(
      () => suspendPortfolio(portfolioId, reason),
      (suspension) =>
        actions.done(
          withPortfolioStatus(suspension),
          reportOpen ? `${labels.done(username)} ${labels.stillOpen}` : labels.done(username),
        ),
      (error) => (error.kind === 'forbidden' ? labels.own : actionErrorText(error)),
    )
  }

  return (
    <AlertDialog open={open} onOpenChange={openOrClose}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="destructive" className="h-10">
          {labels.open}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle className="wrap-anywhere">{labels.title(username)}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {labels.description(username)}
        </AlertDialogDescription>
        <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-3">
          <Field
            label={labels.reason}
            limit={{ value: reason, max: REASON_MAX }}
            error={missing ? labels.required : undefined}
          >
            {(control) => (
              <Textarea
                {...control}
                ref={input}
                dir="auto"
                rows={4}
                required
                value={reason}
                readOnly={sending}
                onChange={(event) => {
                  setReason(event.target.value)
                  setMissing(false)
                }}
              />
            )}
          </Field>
          {failure && <Alert variant="destructive">{failure}</Alert>}
          <p role="status" className="text-sm text-muted-foreground empty:sr-only">
            {sending && texts.admin.sending}
          </p>
          <div className="flex flex-wrap justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="h-10" disabled={sending}>
                {texts.admin.cancel}
              </Button>
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              className="h-10 aria-disabled:opacity-50"
              aria-disabled={sending}
            >
              {labels.confirm}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
