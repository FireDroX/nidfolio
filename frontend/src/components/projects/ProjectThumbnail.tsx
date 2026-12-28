import { useEffect, useRef, useState, type ReactNode } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getProjectImage } from '#api/projects'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { useBlobImage } from '#hooks/useBlobImage'
import { apiErrorText } from '#lib/api-error-text'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

interface ProjectThumbnailProps {
  id: string
  name: string
  version: string | null
  children: ReactNode
}

export function ProjectThumbnail({ id, name, version, children }: ProjectThumbnailProps) {
  const labels = texts.projects.image
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ wanted: string; image?: Blob; error?: ApiError }>()
  const frame = useRef<HTMLDivElement>(null)
  const wanted = `${version}:${attempt}`
  const current = result?.wanted === wanted ? result : undefined
  const show = useBlobImage(current?.image)

  useEffect(() => {
    if (version === null) {
      return
    }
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
  }, [id, version, wanted])

  const missing = version === null || current?.error?.kind === 'notFound'

  return (
    <>
      <div
        ref={frame}
        tabIndex={-1}
        className={cn(
          'flex aspect-16/10 w-20 items-center justify-center self-start overflow-hidden rounded-md border md:w-28',
          missing ? 'border-dashed border-input' : 'bg-muted',
        )}
      >
        {missing ? (
          <span className="text-center text-xs text-muted-foreground">{labels.none}</span>
        ) : (
          current?.image && (
            <img ref={show} alt={labels.currentAlt(name)} className="size-full object-contain" />
          )
        )}
      </div>
      {children}
      {!missing && current?.error && (
        <div className="col-span-full flex flex-col items-start gap-2">
          <Alert variant="destructive">
            {labels.loadFailed} {apiErrorText(current.error)}
          </Alert>
          <Button
            variant="outline"
            onClick={() => {
              frame.current?.focus()
              setAttempt((previous) => previous + 1)
            }}
          >
            {texts.common.retry}
          </Button>
        </div>
      )}
    </>
  )
}
