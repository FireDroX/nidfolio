import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { RemoveImageDialog } from '#components/RemoveImageDialog'
import { Alert } from '#components/ui/alert'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import { useBlobImage } from '#hooks/useBlobImage'
import { IMAGE_TYPES, imageFileProblem } from '#lib/image-file'
import { texts } from '../../texts'

interface ProjectImageFieldProps {
  file: File | null
  present: boolean
  error?: string
  frozen: boolean
  onChange: (file: File | null) => void
  remove: () => Promise<void>
  onRemoved: () => void
}

export function ProjectImageField({
  file,
  present,
  error,
  frozen,
  onChange,
  remove,
  onRemoved,
}: ProjectImageFieldProps) {
  const labels = texts.projects.image
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const [problem, setProblem] = useState<string>()
  const [removed, setRemoved] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const showChosen = useBlobImage(file ?? undefined)
  const message = problem ?? error

  const clearInput = () => {
    if (input.current) {
      input.current.value = ''
    }
  }

  useEffect(() => {
    if (!file) {
      clearInput()
    }
  }, [file])

  const reject = (reason: string) => {
    clearInput()
    setProblem(reason)
    onChange(null)
  }

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    if (frozen) {
      return
    }
    setRemoved(false)
    const chosen = event.target.files?.[0] ?? null
    const found = chosen && imageFileProblem(chosen)
    if (found) {
      reject(labels[found])
    } else {
      setProblem(undefined)
      onChange(chosen)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={inputId}>{labels.label}</Label>
      <Input
        ref={input}
        id={inputId}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        aria-describedby={message ? `${hintId} ${errorId}` : hintId}
        aria-invalid={Boolean(message)}
        aria-disabled={frozen || undefined}
        className="h-auto py-2"
        onClick={(event) => frozen && event.preventDefault()}
        onChange={choose}
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        {labels.hint}
      </p>
      {file && (
        <img
          ref={showChosen}
          alt={labels.previewAlt}
          className="max-h-48 max-w-full self-start rounded-lg border object-contain"
          onError={() => reject(labels.undisplayable)}
        />
      )}
      {message && (
        <Alert id={errorId} variant="destructive">
          {message}
        </Alert>
      )}
      <RemoveImageDialog
        labels={labels}
        present={present}
        disabled={frozen}
        remove={remove}
        onRemoved={() => {
          setRemoved(true)
          onRemoved()
        }}
        focusAfterRemoval={() => input.current?.focus()}
      />
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {removed && labels.removed}
      </p>
    </div>
  )
}
