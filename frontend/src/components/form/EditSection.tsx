import { useId, type ReactNode } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import type { EditFormStatus } from '#hooks/useEditForm'
import { texts } from '../../texts'

interface EditSectionProps {
  title: string
  saveLabel: string
  saveDescribedBy?: string
  form: EditFormStatus
  children: ReactNode
}

export function EditSection({
  title,
  saveLabel,
  saveDescribedBy,
  form,
  children,
}: EditSectionProps) {
  const headingId = useId()
  const { formRef, submit, saving, dirty, outcome, failure } = form
  const status = saving
    ? texts.form.saving
    : dirty
      ? texts.form.dirty
      : outcome && texts.form[outcome]

  return (
    <section className="flex flex-col gap-4 border-t pt-4">
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>
      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        aria-labelledby={headingId}
        className="flex flex-col gap-4"
      >
        {children}
        {failure && <ApiErrorMessage error={failure} prefix={texts.form.notSaved} />}
        <Button
          type="submit"
          className="h-10 self-start aria-disabled:opacity-50"
          aria-disabled={saving}
          aria-describedby={saveDescribedBy}
        >
          {saveLabel}
        </Button>
        <p role="status" className="min-h-5 text-sm text-muted-foreground">
          {status}
        </p>
      </form>
    </section>
  )
}
