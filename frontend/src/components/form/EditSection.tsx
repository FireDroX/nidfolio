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
        inline ? 'rounded-lg border bg-card p-3.5 md:p-5' : 'border-t pt-4',
      )}
    >
      <Heading id={headingId} className="wrap-anywhere">
        {title}
      </Heading>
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
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant={saveVariant ?? (onCancel ? 'mark' : 'outline')}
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
        </div>
        <p role="status" className="min-h-5 text-sm text-muted-foreground">
          {status}
        </p>
      </form>
    </section>
  )
}
