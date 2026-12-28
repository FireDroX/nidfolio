import type { FormEvent, Ref } from 'react'
import type { ApiError } from '#api/client'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { EmptyState } from '#components/EmptyState'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { TemplatesState } from '#hooks/useTemplates'
import { portfolioAddress } from '../../config'
import { texts } from '../../texts'
import { TemplateCard } from './TemplateCard'

export type CreationFailure = 'missingChoice' | 'unavailableTemplate' | ApiError

interface TemplateStepProps {
  username: string
  templates: TemplatesState
  choice: string | undefined
  busy: boolean
  failure: CreationFailure | undefined
  firstChoiceRef: Ref<HTMLInputElement>
  onSelect: (slug: string) => void
  onRetry: () => void
  onBack: () => void
  onSubmit: () => void
}

function Failure({ failure }: { failure: CreationFailure }) {
  if (failure === 'missingChoice') {
    return <Alert variant="destructive">{texts.onboarding.template.required}</Alert>
  }
  if (failure === 'unavailableTemplate') {
    return <Alert variant="destructive">{texts.onboarding.template.unavailable}</Alert>
  }
  return <ApiErrorMessage error={failure} />
}

export function TemplateStep({
  username,
  templates,
  choice,
  busy,
  failure,
  firstChoiceRef,
  onSelect,
  onRetry,
  onBack,
  onSubmit,
}: TemplateStepProps) {
  const labels = texts.onboarding.template
  const choosable = templates.status === 'ready' && templates.templates.length > 0

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <p>
        <span className="block text-sm text-muted-foreground">{labels.address}</span>{' '}
        <span className="block font-display font-semibold wrap-anywhere">
          {portfolioAddress(username)}
        </span>
      </p>
      {templates.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      )}
      {templates.status === 'error' && (
        <>
          <ApiErrorMessage error={templates.error} />
          <Button type="button" variant="outline" className="self-start" onClick={onRetry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {templates.status === 'ready' && templates.templates.length === 0 && (
        <EmptyState>
          <p>{labels.empty}</p>
        </EmptyState>
      )}
      {choosable && (
        <fieldset>
          <legend className="sr-only">{labels.legend}</legend>
          <div className="grid grid-cols-2 gap-3">
            {templates.templates.map((template, index) => (
              <TemplateCard
                key={template.slug}
                ref={index === 0 ? firstChoiceRef : undefined}
                template={template}
                checked={template.slug === choice}
                onSelect={() => onSelect(template.slug)}
              />
            ))}
          </div>
        </fieldset>
      )}
      {failure && <Failure failure={failure} />}
      <p role="status" className="text-sm text-muted-foreground">
        {busy && labels.creating}
      </p>
      <div className="flex flex-wrap justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          aria-disabled={busy}
          onClick={onBack}
        >
          {labels.back}
        </Button>
        {choosable && (
          <Button type="submit" variant="mark" aria-disabled={busy}>
            {labels.submit}
          </Button>
        )}
      </div>
    </form>
  )
}
