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
    <label className="flex cursor-pointer flex-col gap-2 rounded-lg border p-2 has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary">
      {preview ? (
        <img
          src={preview}
          alt=""
          width={960}
          height={600}
          className="aspect-16/10 h-auto w-full rounded-md border object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex aspect-16/10 w-full items-center justify-center rounded-md border bg-muted text-muted-foreground"
        >
          <ImageOff className="size-6" />
        </span>
      )}
      <span className="flex min-h-6 items-center gap-2 font-medium">
        <input
          ref={ref}
          type="radio"
          name="template"
          value={template.slug}
          checked={checked}
          onChange={onSelect}
          className="size-4 accent-primary"
        />
        {template.name}
      </span>
    </label>
  )
}
