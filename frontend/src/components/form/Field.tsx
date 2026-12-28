import { useId, type ReactNode } from 'react'
import { Label } from '#components/ui/label'
import { lengthError } from '#lib/length-error'
import { texts } from '../../texts'

export interface FieldControl {
  id: string
  'aria-describedby': string | undefined
  'aria-invalid': boolean
}

interface FieldProps {
  label: string
  limit?: { value: string; max: number }
  counter?: string
  hint?: ReactNode
  error?: string
  children: (control: FieldControl) => ReactNode
}

export function Field({ label, limit, counter, hint, error, children }: FieldProps) {
  const id = useId()
  const message = (limit && lengthError(limit.value, limit.max)) ?? error
  const hintId = hint ? `${id}-hint` : undefined
  const counterText = counter ?? (limit && texts.form.counter([...limit.value].length, limit.max))
  const counterId = counterText ? `${id}-counter` : undefined
  const errorId = message && `${id}-error`
  const describedBy = [hintId, counterId, errorId].filter(Boolean).join(' ')

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': Boolean(message),
      })}
      {(hint || counterText) && (
        <div className="flex justify-between gap-3">
          {hint && (
            <p id={hintId} className="min-w-0 text-sm text-muted-foreground">
              {hint}
            </p>
          )}
          {counterText && (
            <p id={counterId} className="ml-auto text-xs whitespace-nowrap text-muted-foreground">
              {counterText}
            </p>
          )}
        </div>
      )}
      {message && (
        <p id={errorId} className="text-sm font-semibold text-destructive">
          {message}
        </p>
      )}
    </div>
  )
}
