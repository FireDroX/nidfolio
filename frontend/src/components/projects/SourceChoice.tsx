import { useId } from 'react'
import { texts } from '../../texts'

export type FileSource = 'none' | 'repository' | 'zip'

interface SourceChoiceProps<T extends FileSource> {
  options: readonly T[]
  value: T
  frozen: boolean
  onChange: (value: T) => void
}

export function SourceChoice<T extends FileSource>({
  options,
  value,
  frozen,
  onChange,
}: SourceChoiceProps<T>) {
  const labels = texts.projects.bundle.source
  const name = useId()

  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="pb-1 text-sm font-medium">{labels.legend}</legend>
      {options.map((option) => (
        <label key={option} className="flex min-h-8 items-center gap-2 text-sm">
          <input
            type="radio"
            name={name}
            className="size-5 shrink-0 accent-primary"
            checked={option === value}
            aria-disabled={frozen || undefined}
            onChange={() => !frozen && onChange(option)}
          />
          {labels[option]}
        </label>
      ))}
    </fieldset>
  )
}
