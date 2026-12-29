import { useId, useRef, useState } from 'react'
import { resolveFeedback, type Feedback } from '#api/admin'
import { asApiError } from '#api/client'
import { Alert } from '#components/ui/alert'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { actionErrorText } from '#lib/action-error-text'
import { texts } from '../../texts'
import { Moment } from './Moment'

export interface FeedbackActions {
  start: () => void
  done: (saved: Feedback) => void
  gone: () => void
}

export function FeedbackItem({
  feedback,
  actions,
}: {
  feedback: Feedback
  actions: FeedbackActions
}) {
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string>()
  const busy = useRef(false)
  const headingId = useId()
  const labels = texts.admin.feedback
  const { author, status, resolvedAt } = feedback
  const client = [feedback.browser, feedback.system].filter(Boolean).join(', ')

  const resolve = async () => {
    if (busy.current) {
      return
    }
    busy.current = true
    setSending(true)
    setFailure(undefined)
    actions.start()
    try {
      actions.done(await resolveFeedback(feedback.id))
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.kind === 'notFound') {
        actions.gone()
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
      className="flex min-w-0 flex-col gap-2 border-b py-4 wrap-anywhere"
    >
      <h3 id={headingId}>
        <bdi>{author.username === null ? author.email : `@${author.username}`}</bdi>
      </h3>
      {author.username !== null && (
        <p className="text-sm">
          <bdi>{author.email}</bdi>
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        <Moment date={feedback.createdAt} />
      </p>
      <p className="text-sm">
        {labels.concerned} <bdi>{feedback.page}</bdi>
      </p>
      {client && (
        <p className="text-sm">
          {labels.client} <bdi>{client}</bdi>
        </p>
      )}
      <p dir="auto" className="whitespace-pre-wrap">
        {feedback.message}
      </p>
      {status === 'resolved' && <Badge variant="outline">{labels.resolved}</Badge>}
      {resolvedAt && (
        <p className="text-sm">
          {texts.admin.resolvedOn} <Moment date={resolvedAt} />
        </p>
      )}
      {status === 'open' && (
        <Button
          type="button"
          className="self-start"
          aria-disabled={sending}
          aria-describedby={headingId}
          onClick={resolve}
        >
          {labels.resolve}
        </Button>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {sending && texts.admin.sending}
      </p>
      {failure && <Alert variant="destructive">{failure}</Alert>}
    </li>
  )
}
