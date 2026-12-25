import { useEffect, useRef, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getProjectImage } from '#api/projects'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { useBlobImage } from '#hooks/useBlobImage'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../../texts'

interface ProjectThumbnailProps {
  id: string
  name: string
  version: string
}

export function ProjectThumbnail({ id, name, version }: ProjectThumbnailProps) {
  const labels = texts.projects.image
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ wanted: string; image?: Blob; error?: ApiError }>()
  const frame = useRef<HTMLDivElement>(null)
  const wanted = `${version}:${attempt}`
  const current = result?.wanted === wanted ? result : undefined
  const show = useBlobImage(current?.image)

  useEffect(() => {
    const controller = new AbortController()
    const settle = (outcome: { image?: Blob; error?: ApiError }) => {
      if (!controller.signal.aborted) {
        setResult({ wanted, ...outcome })
      }
    }
    getProjectImage(id, controller.signal).then(
      (image) => settle({ image }),
      (failure: unknown) => settle({ error: asApiError(failure) }),
    )
    return () => controller.abort()
  }, [id, wanted])

  if (current?.error?.kind === 'notFound') {
    return null
  }
  return (
    <>
      <div
        ref={frame}
        tabIndex={-1}
        className="flex h-24 w-40 items-center justify-center overflow-hidden rounded-lg border bg-muted"
      >
        {current?.image && (
          <img
            ref={show}
            alt={labels.currentAlt(name)}
            className="size-full object-contain"
          />
        )}
      </div>
      {current?.error && (
        <>
          <Alert variant="destructive">
            {labels.loadFailed} {apiErrorText(current.error)}
          </Alert>
          <Button
            variant="outline"
            className="h-10 self-start"
            onClick={() => {
              frame.current?.focus()
              setAttempt((previous) => previous + 1)
            }}
          >
            {texts.common.retry}
          </Button>
        </>
      )}
    </>
  )
}
