import { MessageSquare } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import type { Account } from '#api/auth'
import { asApiError, type ApiError } from '#api/client'
import { FEEDBACK_MESSAGE_MAX, sendFeedback } from '#api/feedback'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Field } from '#components/form/Field'
import { MENU_ENTRY } from '#components/menu-entry'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#components/ui/alert-dialog'
import { alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { Textarea } from '#components/ui/textarea'
import { feedbackClient } from '#lib/feedback-client'
import { feedbackPage } from '#lib/feedback-page'
import { lengthError } from '#lib/length-error'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

export function FeedbackDialog({ account }: { account: Account }) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [failure, setFailure] = useState<ApiError>()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const busy = useRef(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const confirmation = useRef<HTMLParagraphElement>(null)
  const { portfolio } = usePortfolio()
  const page = feedbackPage(useLocation().pathname)
  const client = feedbackClient(navigator)
  const labels = texts.feedback

  useEffect(() => {
    if (sent) {
      confirmation.current?.focus()
    }
  }, [sent])

  const openOrClose = (next: boolean) => {
    if (busy.current) {
      return
    }
    if (next) {
      setSent(false)
      setFieldError(undefined)
      setFailure(undefined)
    }
    setOpen(next)
  }

  const focusMessage = (event: Event) => {
    event.preventDefault()
    input.current?.focus()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy.current) {
      return
    }
    const blank = !message.trim()
    setFieldError(blank ? labels.required : undefined)
    setFailure(undefined)
    if (blank || lengthError(message, FEEDBACK_MESSAGE_MAX)) {
      input.current?.focus()
      return
    }
    busy.current = true
    setSending(true)
    try {
      await sendFeedback({ message, page, ...client })
      setMessage('')
      setSent(true)
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.field === 'message') {
        setFieldError(texts.form.refused)
        input.current?.focus()
      } else {
        setFailure(apiError)
      }
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={openOrClose}>
      <AlertDialogTrigger asChild>
        <button type="button" className={MENU_ENTRY}>
          <MessageSquare aria-hidden="true" />
          {labels.open}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent onOpenAutoFocus={focusMessage}>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.description}</AlertDialogDescription>
        </div>
        {sent ? (
          <>
            <p ref={confirmation} tabIndex={-1} className={alertVariants()}>
              {labels.sent}
            </p>
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="self-end">
                {labels.close}
              </Button>
            </AlertDialogCancel>
          </>
        ) : (
          <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
            <Field
              label={labels.message}
              limit={{ value: message, max: FEEDBACK_MESSAGE_MAX }}
              error={fieldError}
            >
              {(control) => (
                <Textarea
                  {...control}
                  ref={input}
                  dir="auto"
                  rows={5}
                  required
                  value={message}
                  readOnly={sending}
                  onChange={(event) => {
                    setMessage(event.target.value)
                    setFieldError(undefined)
                  }}
                />
              )}
            </Field>
            <div className="rounded-md bg-background px-3.5 py-3 text-xs wrap-anywhere">
              <p>{labels.attached}</p>
              <dl className="mt-1.5">
                <div>
                  <dt className="inline font-semibold">{labels.page}</dt>{' '}
                  <dd className="inline">
                    <bdi>{page}</bdi>
                  </dd>
                </div>
                {client.browser && (
                  <div>
                    <dt className="inline font-semibold">{labels.browser}</dt>{' '}
                    <dd className="inline">{client.browser}</dd>
                  </div>
                )}
                {client.system && (
                  <div>
                    <dt className="inline font-semibold">{labels.system}</dt>{' '}
                    <dd className="inline">{client.system}</dd>
                  </div>
                )}
                <div>
                  <dt className="inline font-semibold">{labels.account}</dt>{' '}
                  <dd className="inline">
                    {portfolio && (
                      <>
                        <bdi>@{portfolio.username}</bdi>,{' '}
                      </>
                    )}
                    <bdi>{account.email}</bdi>
                  </dd>
                </div>
              </dl>
            </div>
            {failure && <ApiErrorMessage error={failure} />}
            <p role="status" className="text-sm text-muted-foreground empty:sr-only">
              {sending && labels.sending}
            </p>
            <div className="flex flex-wrap justify-between gap-3">
              <AlertDialogCancel asChild>
                <Button type="button" variant="outline" disabled={sending}>
                  {labels.cancel}
                </Button>
              </AlertDialogCancel>
              <Button
                type="submit"
                variant="mark"
                aria-disabled={sending}
              >
                {labels.submit}
              </Button>
            </div>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
