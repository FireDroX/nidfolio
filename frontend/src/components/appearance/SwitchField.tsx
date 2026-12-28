import { useId } from 'react'
import { Label } from '#components/ui/label'
import { Switch } from '#components/ui/switch'

interface SwitchFieldProps {
  label: string
  accessibleName?: string
  hint?: string
  checked: boolean
  pending?: boolean
  onChange: (checked: boolean) => void
}

export function SwitchField({
  label,
  accessibleName,
  hint,
  checked,
  pending,
  onChange,
}: SwitchFieldProps) {
  const id = useId()
  const hintId = hint && `${id}-hint`

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        <Switch
          id={id}
          className="aria-disabled:opacity-50"
          aria-label={accessibleName}
          aria-describedby={hintId}
          aria-disabled={pending}
          checked={checked}
          onCheckedChange={onChange}
        />
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
