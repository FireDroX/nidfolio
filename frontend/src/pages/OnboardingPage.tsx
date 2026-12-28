import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, asApiError } from '#api/client'
import { createPortfolio } from '#api/portfolio'
import { OnboardingProgress } from '#components/onboarding/OnboardingProgress'
import { TemplateStep, type CreationFailure } from '#components/onboarding/TemplateStep'
import { UsernameStep } from '#components/onboarding/UsernameStep'
import { usePageTitle } from '#hooks/usePageTitle'
import { useTemplates } from '#hooks/useTemplates'
import { useUsernameAvailability } from '#hooks/useUsernameAvailability'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

export function OnboardingPage() {
  const { setPortfolio, reload: reloadPortfolio } = usePortfolio()
  const [step, setStep] = useState<1 | 2>(1)
  const [username, setUsername] = useState('')
  const [acceptsTerms, setAcceptsTerms] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<CreationFailure>()
  const { availability, retry, markTaken } = useUsernameAvailability(username)
  const templates = useTemplates()
  const sending = useRef(false)
  const previousStep = useRef(step)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const firstChoice = useRef<HTMLInputElement>(null)
  const labels = texts.onboarding[step === 1 ? 'username' : 'template']
  usePageTitle(labels.title)

  const choice =
    templates.state.status === 'ready' &&
    templates.state.templates.some((template) => template.slug === selected)
      ? selected
      : undefined

  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step
      const target = step === 1 ? input : heading
      target.current?.focus()
    }
  }, [step])

  const goForward = useCallback(() => {
    setFailure(undefined)
    setStep(2)
  }, [])

  const recover = async (error: ApiError) => {
    if (error.field === 'username') {
      if (error.status === 409) {
        markTaken()
      } else {
        retry()
      }
      setStep(1)
    } else if (error.field === 'template') {
      setFailure('unavailableTemplate')
      templates.reload()
    } else if (error.status === 409) {
      try {
        if (await reloadPortfolio()) {
          return true
        }
        setFailure(error)
      } catch (reloadError) {
        setFailure(asApiError(reloadError))
      }
    } else {
      setFailure(error)
    }
    return false
  }

  const create = async () => {
    if (sending.current) {
      return
    }
    if (!choice) {
      setFailure('missingChoice')
      firstChoice.current?.focus()
      return
    }
    sending.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      setPortfolio(await createPortfolio({ username, template: choice, acceptsTerms: true }))
    } catch (error) {
      if (!(await recover(asApiError(error)))) {
        sending.current = false
        setBusy(false)
      }
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <OnboardingProgress step={step} />
      <p id="onboarding-step" className="text-sm text-muted-foreground">
        {texts.onboarding.step(step)}
      </p>
      <h1
        ref={heading}
        tabIndex={-1}
        aria-describedby="onboarding-step"
      >
        {labels.heading}
      </h1>
      {step === 1 ? (
        <UsernameStep
          username={username}
          availability={availability}
          inputRef={input}
          onChange={setUsername}
          acceptsTerms={acceptsTerms}
          onAcceptsTermsChange={setAcceptsTerms}
          onRetry={retry}
          onContinue={goForward}
        />
      ) : (
        <TemplateStep
          username={username}
          templates={templates.state}
          choice={choice}
          busy={busy}
          failure={failure}
          firstChoiceRef={firstChoice}
          onSelect={(slug) => {
            setSelected(slug)
            setFailure(undefined)
          }}
          onRetry={templates.retry}
          onBack={() => {
            if (!sending.current) {
              setStep(1)
            }
          }}
          onSubmit={create}
        />
      )}
    </div>
  )
}
