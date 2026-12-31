import { useId } from 'react'
import { CvImportDialog } from '#components/home/CvImportDialog'
import { useCvImportAvailability } from '#hooks/useCvImportAvailability'
import { texts } from '../../texts'

export function CvImport() {
  const model = useCvImportAvailability()
  const headingId = useId()
  const labels = texts.cvImport

  if (!model) {
    return null
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-9 flex min-w-0 flex-col items-start gap-2 border-t pt-5"
    >
      <h2 id={headingId}>{labels.heading}</h2>
      <p>{labels.intro}</p>
      <CvImportDialog model={model} />
    </section>
  )
}
