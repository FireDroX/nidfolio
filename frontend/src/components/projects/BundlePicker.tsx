import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Alert } from '#components/ui/alert'
import { Input } from '#components/ui/input'
import { bundleFileError } from '#lib/bundle-file'
import { formatBytes } from '#lib/format-bytes'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

interface BundlePickerProps {
  label: string
  file: File | null
  maxBytes: number
  error?: string
  frozen: boolean
  onChange: (file: File | null) => void
}

export function BundlePicker({ label, file, maxBytes, error, frozen, onChange }: BundlePickerProps) {
  const labels = texts.projects.bundle
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const [problem, setProblem] = useState<string>()
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const latestChange = useRef(onChange)
  const latestChoice = useRef(0)
  const message = problem ?? error

  useLayoutEffect(() => {
    latestChange.current = onChange
  })

  const choose = async (files: File[]) => {
    if (frozen || files.length === 0) {
      return
    }
    const choice = ++latestChoice.current
    const [chosen] = files
    const found = files.length > 1 ? labels.several : await bundleFileError(chosen, maxBytes)
    if (choice !== latestChoice.current) {
      return
    }
    setProblem(found)
    if (found && input.current) {
      input.current.value = ''
    }
    latestChange.current(found ? null : chosen)
  }

  return (
    <div
      data-testid="bundle-drop"
      className={cn(
        'flex min-w-0 flex-col gap-1.5 rounded-lg border border-dashed p-3',
        over && 'border-ring bg-muted',
      )}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(!frozen)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver(false)
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        void choose([...event.dataTransfer.files])
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <Input
        ref={input}
        id={inputId}
        type="file"
        accept=".zip"
        className="h-auto py-2"
        aria-describedby={message ? `${hintId} ${errorId}` : hintId}
        aria-invalid={Boolean(message)}
        aria-disabled={frozen || undefined}
        onClick={(event) => {
          if (frozen) {
            event.preventDefault()
          } else {
            event.currentTarget.value = ''
          }
        }}
        onChange={(event) => void choose([...(event.target.files ?? [])])}
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        {labels.hint(formatBytes(maxBytes, 1024))}
      </p>
      <p role="status" className="text-sm wrap-anywhere empty:sr-only">
        {file && labels.chosen(file.name, formatBytes(file.size, 1024))}
      </p>
      {message && (
        <Alert id={errorId} variant="destructive" className="wrap-anywhere">
          {message}
        </Alert>
      )}
    </div>
  )
}
