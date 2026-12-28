import { Copy } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'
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
import { alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { useLinkCopy } from '#hooks/useLinkCopy'
import { usePublication } from '#hooks/usePublication'
import { hasDefaultHeadline } from '#lib/guide-steps'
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
          <p className="text-sm text-muted-foreground">
            {labels.futureAddress}{' '}
            <span className="font-semibold break-all text-foreground">{url}</span>
          </p>
          <PublicationErrors missing={missing} />
          {hasDefaultHeadline(portfolio) && (
            <p className={alertVariants()}>
              {labels.defaultHeadline}{' '}
              <Link to="/profile" className="underline underline-offset-4">
                {labels.writeHeadline}
              </Link>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              type="button"
              variant={unsaved ? 'outline' : 'mark'}
              aria-disabled={unsaved || action !== undefined}
              aria-describedby={unsaved ? reasonId : undefined}
              onClick={() => !unsaved && change(publish)}
            >
              {labels.publish}
            </Button>
            {unsaved && (
              <p id={reasonId} className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
                {labels.saveFirst}
              </p>
            )}
          </div>
        </>
      )}
      {status === 'published' && (
        <>
          <p>{labels.published}</p>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="self-start font-display text-xl font-semibold wrap-anywhere text-primary underline underline-offset-4"
          >
            {url}
          </a>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={unsaved ? 'outline' : 'mark'}
              onClick={() => linkCopy.copy(url)}
            >
              <Copy aria-hidden="true" />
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
