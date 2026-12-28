import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { EditFormStatus } from '#hooks/useEditForm'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

interface EditSectionProps {
  title: string
  saveLabel: string
  saveDescribedBy?: string
  saveVariant?: ComponentProps<typeof Button>['variant']
  form: EditFormStatus
  heading?: 'h2' | 'h3'
  onCancel?: () => void
  intro?: string
  highlighted?: boolean
  children: ReactNode
}

export function EditSection({
  title,
  saveLabel,
  saveDescribedBy,
  saveVariant,
  form,
  heading: Heading = 'h2',
  onCancel,
  intro,
  highlighted = false,
  children,
}: EditSectionProps) {
  const headingId = useId()
  const [inline] = useState(() => onCancel !== undefined)
  const { formRef, submit, saving, dirty, outcome, failure, failureMessage } = form
  const status = saving
    ? texts.form.saving
    : dirty
      ? texts.form.dirty
      : outcome && texts.form[outcome]

  return (
    <section
      className={cn(
        'flex flex-col gap-4',
        inline ? 'rounded-lg border bg-card p-3.5 md:p-5' : 'border-t pt-5',
      )}
    >
      <div className="flex flex-col gap-1.5">
        <Heading id={headingId} className={cn('wrap-anywhere', inline && 'text-lg')}>
          {title}
        </Heading>
        {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      </div>
      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        aria-labelledby={headingId}
        className="flex flex-col gap-4"
      >
        {children}
        {failureMessage ? (
          <Alert variant="destructive">{failureMessage}</Alert>
        ) : (
          failure && <ApiErrorMessage error={failure} prefix={texts.form.notSaved} />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            type="submit"
            variant={saveVariant ?? (highlighted ? 'mark' : 'outline')}
            aria-disabled={saving}
            aria-describedby={saveDescribedBy}
          >
            {saveLabel}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              aria-disabled={saving}
              onClick={() => !saving && onCancel()}
            >
              {texts.collection.cancel}
            </Button>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {status}
          </p>
        </div>
      </form>
    </section>
  )
}
