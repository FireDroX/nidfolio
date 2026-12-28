import { useId, useRef, useState, type FormEvent } from 'react'
import { deleteAccount } from '#api/account'
import type { Account } from '#api/auth'
import { asApiError, type ApiError } from '#api/client'
import type { Portfolio } from '#api/portfolio'
import { AccountExport } from '#components/account/AccountExport'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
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
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import type { ExportState } from '#hooks/useAccountExport'
import { useSession } from '#session/useSession'
import { texts } from '../../texts'

interface DeleteAccountDialogProps {
  account: Account
  portfolio: Portfolio | null
  exportState: ExportState
  onExport: () => void
}

export function DeleteAccountDialog({
  account,
  portfolio,
  exportState,
  onExport,
}: DeleteAccountDialogProps) {
  const { accountDeleted } = useSession()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<ApiError>()
  const sending = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const labels = texts.account.deletion
  const expected = portfolio ? portfolio.username : account.email
  const erased = portfolio ? [...labels.account, ...labels.portfolio] : labels.account
  const blocked = deleting || exportState.status === 'running' || confirmation !== expected

  const changeOpen = (next: boolean) => {
    if (sending.current) {
      return
    }
    if (next) {
      setConfirmation('')
      setError(undefined)
    }
    setOpen(next)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (blocked || sending.current) {
      return
    }
    sending.current = true
    setDeleting(true)
    setError(undefined)
    try {
      await deleteAccount(confirmation)
      accountDeleted()
    } catch (failure) {
      sending.current = false
      setDeleting(false)
      setError(asApiError(failure))
      input.current?.focus()
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="self-start">
          {labels.open}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.warning}</AlertDialogDescription>
          <ul className="list-disc pl-5">
            {erased.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2.5">
          <p>{labels.exportFirst}</p>
          <AccountExport state={exportState} disabled={deleting} onStart={onExport} />
        </div>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor={inputId}>
              {portfolio ? labels.confirmUsername : labels.confirmEmail}{' '}
              <span className="inline-block max-w-full font-mono wrap-anywhere">{expected}</span>
            </Label>
            <Input
              ref={input}
              id={inputId}
              value={confirmation}
              readOnly={deleting}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
          {error &&
            (error.status === 400 && error.field === 'confirmation' ? (
              <Alert variant="destructive">{labels.mismatch}</Alert>
            ) : (
              <ApiErrorMessage error={error} prefix={labels.failed} />
            ))}
          <p aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground empty:sr-only">
            {deleting && labels.deleting}
          </p>
          <div className="flex flex-wrap justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" disabled={deleting}>
                {labels.cancel}
              </Button>
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={blocked}>
              {labels.submit}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
