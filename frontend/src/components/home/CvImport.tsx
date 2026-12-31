import { useId } from 'react'
import { Link } from 'react-router'
import { Moment } from '#components/admin/Moment'
import { CvImportDialog } from '#components/home/CvImportDialog'
import { useCvImportAvailability } from '#hooks/useCvImportAvailability'
import { useCvImportStatus } from '#hooks/useCvImportStatus'
import { texts } from '../../texts'

export function CvImport() {
  const model = useCvImportAvailability()
  const { pendingUntil, revertible, refresh } = useCvImportStatus()
  const headingId = useId()
  const labels = texts.cvImport

  if (!model && !pendingUntil && !revertible) {
    return null
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-9 flex min-w-0 flex-col items-start gap-2 border-t pt-5"
    >
      <h2 id={headingId}>{labels.heading}</h2>
      {model && <p>{labels.intro}</p>}
      {pendingUntil && (
        <p>
          {labels.pendingUntil} <Moment date={pendingUntil} />.
        </p>
      )}
      {(pendingUntil || revertible) && (
        <Link
          to="/cv-import"
          className="flex min-h-11 items-center text-primary underline underline-offset-4"
        >
          {pendingUntil ? labels.compare : labels.revert}
        </Link>
      )}
      {model && <CvImportDialog model={model} onImported={refresh} />}
    </section>
  )
}
