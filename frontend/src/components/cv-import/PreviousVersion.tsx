import { useRef, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { restorePreviousVersion, type CvPreviousVersion } from '#api/cv-imports'
import { Moment } from '#components/admin/Moment'
import { Section } from '#components/cv-import/parts'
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
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

interface PreviousVersionProps {
  version: CvPreviousVersion
  onRestored: () => void
  onGone: () => void
}

export function PreviousVersion({ version, onRestored, onGone }: PreviousVersionProps) {
  const { portfolio } = usePortfolio()
  const [open, setOpen] = useState(false)
  const [warned, setWarned] = useState(version.modified)
  const [restoring, setRestoring] = useState(false)
  const [error, setError] = useState<ApiError>()
  const sending = useRef(false)
  const labels = texts.cvImport.review.previous

  const changeOpen = (next: boolean) => {
    if (sending.current) {
      return
    }
    setError(undefined)
    setOpen(next)
  }

  const restore = async () => {
    if (sending.current) {
      return
    }
    sending.current = true
    setRestoring(true)
    setError(undefined)
    try {
      await restorePreviousVersion(warned)
      onRestored()
      return
    } catch (caught) {
      const failure = asApiError(caught)
      if (failure.code === 'cv_previous_version_not_found') {
        onGone()
        return
      }
      if (failure.code === 'cv_imported_content_changed') {
        setWarned(true)
      } else {
        setError(failure)
      }
    }
    sending.current = false
    setRestoring(false)
  }

  return (
    <Section title={labels.heading}>
      <p>
        {labels.appliedOn} <Moment date={version.appliedAt} />. {labels.until}{' '}
        <Moment date={version.expiresAt} />.
      </p>
      <p>{labels.effect}</p>
      <AlertDialog open={open} onOpenChange={changeOpen}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline" className="self-start">
            {labels.open}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.effect}</AlertDialogDescription>
          {warned && <Alert variant="destructive">{labels.lost}</Alert>}
          {portfolio?.status === 'published' && (
            <p className="text-sm font-semibold">
              {texts.cvImport.review.siteChanges}{' '}
              <span className="break-all">{portfolio.url}</span>
            </p>
          )}
          {error && <Alert variant="destructive">{apiErrorText(error)}</Alert>}
          <p role="status" className="text-sm text-muted-foreground empty:sr-only">
            {restoring && labels.restoring}
          </p>
          <div className="flex flex-wrap justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" aria-disabled={restoring}>
                {texts.cvImport.review.cancel}
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              aria-disabled={restoring}
              onClick={() => void restore()}
            >
              {labels.confirm}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}
