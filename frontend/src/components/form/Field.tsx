import { useId, type ReactNode } from 'react'
import { Label } from '#components/ui/label'
import { lengthError } from '#lib/length-error'
import { cn } from '#lib/utils'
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
  wanted?: boolean
  children: (control: FieldControl) => ReactNode
}

export function Field({ label, limit, counter, hint, error, wanted, children }: FieldProps) {
  const id = useId()
  const message = (limit && lengthError(limit.value, limit.max)) ?? error
  const hintId = hint ? `${id}-hint` : undefined
  const counterText = counter ?? (limit && texts.form.counter([...limit.value].length, limit.max))
  const counterId = counterText ? `${id}-counter` : undefined
  const errorId = message && `${id}-error`
  const describedBy = [hintId, counterId, errorId].filter(Boolean).join(' ')
  const highlighted = wanted && !message

  return (
    <div
      data-wanted={highlighted || undefined}
      className={cn(
        'flex min-w-0 flex-col gap-1',
        highlighted &&
          '[&>:is(input,textarea,select)]:border-2 [&>:is(input,textarea,select)]:border-foreground',
      )}
    >
      <Label
        htmlFor={id}
        className={cn(highlighted && 'w-fit rounded-sm bg-mark px-1.5 text-mark-foreground')}
      >
        {label}
      </Label>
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
