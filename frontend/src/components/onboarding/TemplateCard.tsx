import { ImageOff } from 'lucide-react'
import type { Ref } from 'react'
import type { Template } from '#api/portfolio'
import { templatePreview } from './template-previews'

interface TemplateCardProps {
  template: Template
  checked: boolean
  onSelect: () => void
  ref?: Ref<HTMLInputElement>
}

export function TemplateCard({ template, checked, onSelect, ref }: TemplateCardProps) {
  const preview = templatePreview(template.slug)

  return (
    <label className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg border bg-card p-2 has-checked:border-foreground has-checked:inset-ring-2 has-checked:inset-ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
      {preview ? (
        <img
          src={preview}
          alt=""
          width={960}
          height={600}
          className="aspect-16/10 h-auto w-full rounded-sm border object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex aspect-16/10 w-full items-center justify-center rounded-sm border bg-muted text-muted-foreground"
        >
          <ImageOff className="size-6" />
        </span>
      )}
      <span className="flex min-h-6 items-center gap-2 font-medium wrap-anywhere">
        <input
          ref={ref}
          type="radio"
          name="template"
          value={template.slug}
          checked={checked}
          onChange={onSelect}
          className="size-5 shrink-0 accent-primary"
        />
        {template.name}
      </span>
    </label>
  )
}
