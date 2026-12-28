import { useId, useRef } from 'react'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import { isHexColor } from '#lib/contrast'
import { texts } from '../../texts'

interface ColorFieldProps {
  label: string
  value: string | undefined
  fallback: string
  error?: string
  onChange: (value: string | undefined) => void
}

export function ColorField({ label, value, fallback, error, onChange }: ColorFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const input = useRef<HTMLInputElement>(null)
  const labels = texts.appearance.colors

  const reset = () => {
    input.current?.focus()
    onChange(undefined)
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <input
          type="color"
          aria-label={labels.picker(label)}
          value={value !== undefined && isHexColor(value) ? value : fallback}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-13 shrink-0 cursor-pointer rounded-md border border-input bg-card p-1"
        />
        <Input
          ref={input}
          id={id}
          value={value ?? fallback}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="w-28 font-mono"
          onChange={(event) => onChange(event.target.value.trim().toLowerCase())}
        />
        {value !== undefined && (
          <Button
            type="button"
            variant="link"
            className="text-sm"
            aria-label={labels.reset(label)}
            onClick={reset}
          >
            {labels.resetShort}
          </Button>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
