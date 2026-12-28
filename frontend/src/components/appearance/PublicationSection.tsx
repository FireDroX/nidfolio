import { useId, useRef, useState } from 'react'
import { PublicationErrors } from '#components/publication/PublicationErrors'
import { SuspensionReason } from '#components/publication/SuspensionReason'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#components/ui/alert-dialog'
import { Button } from '#components/ui/button'
import { useLinkCopy } from '#hooks/useLinkCopy'
import { usePublication } from '#hooks/usePublication'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

export function PublicationSection({ unsaved }: { unsaved: boolean }) {
  const { portfolio } = usePortfolio()
  const { action, failure, missing, publish, unpublish } = usePublication()
  const linkCopy = useLinkCopy()
  const [confirming, setConfirming] = useState(false)
  const confirmed = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const reasonId = useId()
  const labels = texts.appearance.publication

  if (!portfolio) {
    return null
  }
  const { status, url } = portfolio

  const change = async (request: () => Promise<boolean>) => {
    linkCopy.reset()
    if (await request()) {
      heading.current?.focus()
    }
  }

  const confirmUnpublish = () => {
    confirmed.current = true
    setConfirming(false)
    change(unpublish)
  }

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 border-t pt-4">
      <h2 ref={heading} id={headingId} tabIndex={-1}>
        {labels.heading}
      </h2>
      {status === 'suspended' && (
        <>
          <p>{labels.suspended}</p>
          <SuspensionReason reason={portfolio.suspensionReason} />
        </>
      )}
      {status === 'draft' && (
        <>
          <p>{labels.draft}</p>
          <p>
            {labels.futureAddress} <span className="break-all">{url}</span>
          </p>
          <PublicationErrors missing={missing} />
          <Button
            type="button"
            variant="mark"
            className="self-start"
            aria-disabled={unsaved || action !== undefined}
            aria-describedby={unsaved ? reasonId : undefined}
            onClick={() => !unsaved && change(publish)}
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
            <Button type="button" variant="mark" onClick={() => linkCopy.copy(url)}>
              {labels.copy}
            </Button>
            <AlertDialog
              open={confirming}
              onOpenChange={(open) => {
                if (action === undefined) {
                  confirmed.current = false
                  setConfirming(open)
                }
              }}
            >
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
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
                    <Button type="button" variant="outline">
                      {labels.cancel}
                    </Button>
                  </AlertDialogCancel>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={confirmUnpublish}
                  >
                    {labels.confirmUnpublish}
                  </Button>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {linkCopy.result && labels[linkCopy.result]}
          </p>
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {action && labels[action]}
      </p>
      <PublicationErrors failure={failure} />
    </section>
  )
}
