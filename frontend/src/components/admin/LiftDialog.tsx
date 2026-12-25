import { liftSuspension } from '#api/admin'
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
import { texts } from '../../texts'
import { withPortfolioStatus, type ReportActions } from './report-actions'
import { useModeration } from './useModeration'

interface LiftDialogProps {
  portfolioId: number
  username: string
  actions: ReportActions
}

export function LiftDialog({ portfolioId, username, actions }: LiftDialogProps) {
  const { open, changeOpen, sending, failure, send, onCloseAutoFocus } = useModeration(actions)
  const labels = texts.admin.lift

  const confirm = () =>
    send(
      () => liftSuspension(portfolioId),
      (suspension) =>
        actions.done(
          withPortfolioStatus(suspension),
          suspension.status === 'draft'
            ? labels.done(username)
            : labels.already(username, texts.admin.portfolioStatuses[suspension.status]),
        ),
    )

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10">
          {labels.open}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle className="wrap-anywhere">{labels.title(username)}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {labels.description(username)}
        </AlertDialogDescription>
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
            type="button"
            className="h-10 aria-disabled:opacity-50"
            aria-disabled={sending}
            onClick={confirm}
          >
            {labels.confirm}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
