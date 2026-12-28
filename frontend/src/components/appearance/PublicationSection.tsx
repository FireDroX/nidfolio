import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { publish, recordLinkCopy, unpublish } from '#api/appearance'
import { asApiError, type ApiError } from '#api/client'
import type { Portfolio } from '#api/portfolio'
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
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

type Action = 'publishing' | 'unpublishing'
type MissingField = keyof typeof texts.appearance.publication.missingFields

const isMissingField = (field: string): field is MissingField =>
  Object.hasOwn(texts.appearance.publication.missingFields, field)

export function PublicationSection({ unsaved }: { unsaved: boolean }) {
  const { portfolio, setPortfolio, reload } = usePortfolio()
  const [action, setAction] = useState<Action>()
  const [failure, setFailure] = useState<ApiError>()
  const [missing, setMissing] = useState<MissingField[]>([])
  const [copy, setCopy] = useState<'copied' | 'copyFailed'>()
  const [confirming, setConfirming] = useState(false)
  const confirmed = useRef(false)
  const sending = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const reasonId = useId()
  const labels = texts.appearance.publication

  if (!portfolio) {
    return null
  }
  const { status, url } = portfolio
  const suspensionReason = portfolio.suspensionReason?.trim()

  const run = async (next: Action, request: () => Promise<Portfolio>) => {
    if (sending.current) {
      return
    }
    sending.current = true
    setAction(next)
    setFailure(undefined)
    setMissing([])
    setCopy(undefined)
    try {
      setPortfolio(await request())
      heading.current?.focus()
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.kind === 'forbidden') {
        const current = await reload().catch(() => null)
        if (current?.status === 'suspended') {
          heading.current?.focus()
          return
        }
      }
      const fields = apiError.missing?.filter(isMissingField) ?? []
      if (apiError.status === 409 && fields.length > 0) {
        setMissing(fields)
      } else {
        setFailure(apiError)
      }
    } finally {
      sending.current = false
      setAction(undefined)
    }
  }

  const copyLink = async () => {
    setCopy(undefined)
    const writing = (async () => navigator.clipboard.writeText(url))()
    recordLinkCopy().catch(() => undefined)
    try {
      await writing
      setCopy('copied')
    } catch {
      setCopy('copyFailed')
    }
  }

  const confirmUnpublish = () => {
    confirmed.current = true
    setConfirming(false)
    run('unpublishing', unpublish)
  }

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 border-t pt-4">
      <h2 ref={heading} id={headingId} tabIndex={-1} className="text-lg font-semibold">
        {labels.heading}
      </h2>
      {status === 'suspended' && (
        <>
          <p>{labels.suspended}</p>
          {suspensionReason && (
            <p>
              {labels.suspensionReason}{' '}
              <span className="whitespace-pre-wrap wrap-anywhere">{suspensionReason}</span>
            </p>
          )}
        </>
      )}
      {status === 'draft' && (
        <>
          <p>{labels.draft}</p>
          <p>
            {labels.futureAddress} <span className="break-all">{url}</span>
          </p>
          {missing.length > 0 && (
            <Alert variant="destructive">
              <p>{labels.missing}</p>
              <ul className="list-disc pl-5">
                {missing.map((field) => (
                  <li key={field}>
                    <Link to="/profile" className="underline underline-offset-4">
                      {labels.missingFields[field]}
                    </Link>
                  </li>
                ))}
              </ul>
            </Alert>
          )}
          <Button
            type="button"
            className="h-10 self-start aria-disabled:opacity-50"
            aria-disabled={unsaved || action !== undefined}
            aria-describedby={unsaved ? reasonId : undefined}
            onClick={() => !unsaved && run('publishing', publish)}
          >
            {labels.publish}
          </Button>
          {unsaved && (
            <p id={reasonId} className="text-sm text-muted-foreground">
              {labels.saveFirst}
            </p>
          )}
        </>
      )}
      {status === 'published' && (
        <>
          <p>
            {labels.published}{' '}
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="break-all text-primary underline underline-offset-4"
            >
              {url}
            </a>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="h-10" onClick={copyLink}>
              {labels.copy}
            </Button>
            <AlertDialog
              open={confirming}
              onOpenChange={(open) => {
                if (!sending.current) {
                  confirmed.current = false
                  setConfirming(open)
                }
              }}
            >
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 aria-disabled:opacity-50"
                  aria-disabled={action !== undefined}
                >
                  {labels.unpublish}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent
                onCloseAutoFocus={(event) => {
                  if (confirmed.current) {
                    event.preventDefault()
                    heading.current?.focus()
                  }
                }}
              >
                <AlertDialogTitle>{labels.unpublishTitle}</AlertDialogTitle>
                <AlertDialogDescription>{labels.unpublishWarning}</AlertDialogDescription>
                <div className="flex flex-wrap justify-between gap-3">
                  <AlertDialogCancel asChild>
                    <Button type="button" variant="outline" className="h-10">
                      {labels.cancel}
                    </Button>
                  </AlertDialogCancel>
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-10"
                    onClick={confirmUnpublish}
                  >
                    {labels.confirmUnpublish}
                  </Button>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {copy && labels[copy]}
          </p>
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {action && labels[action]}
      </p>
      {failure && <ApiErrorMessage error={failure} />}
    </section>
  )
}
