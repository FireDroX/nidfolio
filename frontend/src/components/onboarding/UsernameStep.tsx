import { CircleCheck, CircleX } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import type { UsernameAvailability } from '#hooks/useUsernameAvailability'
import { cn } from '#lib/utils'
import { legalAddress, portfolioAddress } from '../../config'
import { texts } from '../../texts'

interface UsernameStepProps {
  username: string
  availability: UsernameAvailability
  inputRef: RefObject<HTMLInputElement | null>
  onChange: (username: string) => void
  acceptsTerms: boolean
  onAcceptsTermsChange: (accepts: boolean) => void
  onRetry: () => void
  onContinue: () => void
}

export function UsernameStep({
  username,
  availability,
  inputRef,
  onChange,
  acceptsTerms,
  onAcceptsTermsChange,
  onRetry,
  onContinue,
}: UsernameStepProps) {
  const [required, setRequired] = useState(false)
  const [termsMissing, setTermsMissing] = useState(false)
  const terms = useRef<HTMLInputElement>(null)
  const continueRequested = useRef(false)
  const { status } = availability
  const refused = status === 'invalid' || status === 'reserved' || status === 'taken'
  const labels = texts.onboarding.username

  useEffect(() => {
    if (status === 'checking') {
      return
    }
    const requested = continueRequested.current
    continueRequested.current = false
    if (requested && status === 'available') {
      onContinue()
    }
  }, [status, onContinue])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (status === 'available' || status === 'checking') {
      if (!acceptsTerms) {
        setTermsMissing(true)
        terms.current?.focus()
      } else if (status === 'available') {
        onContinue()
      } else {
        continueRequested.current = true
      }
    } else if (status === 'error') {
      onRetry()
    } else {
      setRequired(status === 'idle')
      inputRef.current?.focus()
    }
  }

  const message =
    status === 'idle'
      ? required && labels.required
      : status !== 'error' && labels.status[status]

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="username">{labels.label}</Label>
        <Input
          ref={inputRef}
          id="username"
          name="username"
          value={username}
          onChange={(event) => {
            continueRequested.current = false
            setRequired(false)
            onChange(event.target.value)
          }}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={64}
          aria-invalid={refused || required}
          aria-describedby="username-rules username-status"
        />
        <p id="username-rules" className="text-sm text-muted-foreground">
          {labels.rules}
        </p>
      </div>
      <p>
        <span className="block text-sm text-muted-foreground">{labels.address}</span>{' '}
        <span className="block font-display text-xl font-semibold wrap-anywhere">
          {portfolioAddress(username || labels.placeholder)}
        </span>
      </p>
      <p
        id="username-status"
        role="status"
        className={cn(
          'flex min-h-5 items-start gap-2 text-sm',
          refused || required ? 'font-semibold text-destructive' : 'text-muted-foreground',
        )}
      >
        {status === 'available' && (
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        )}
        {(refused || required) && (
          <CircleX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        )}
        {message}
      </p>
      {availability.status === 'error' && (
        <>
          <ApiErrorMessage error={availability.error} />
          <Button type="button" variant="outline" className="self-start" onClick={onRetry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      <div className="flex flex-col items-start gap-1">
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
          <input
            ref={terms}
            type="checkbox"
            required
            className="size-5 shrink-0 accent-primary"
            checked={acceptsTerms}
            onChange={(event) => {
              continueRequested.current = false
              setTermsMissing(false)
              onAcceptsTermsChange(event.target.checked)
            }}
            aria-invalid={termsMissing}
            aria-describedby="terms-status"
          />
          {labels.acceptTerms}
        </label>
        <a
          href={legalAddress('terms')}
          target="_blank"
          rel="noreferrer"
          aria-label={texts.legal.newTab(labels.readTerms)}
          className="text-sm underline underline-offset-3"
        >
          {labels.readTerms}
        </a>
        <p
          id="terms-status"
          role="status"
          className="flex items-start gap-2 text-sm font-semibold text-destructive"
        >
          {termsMissing && (
            <>
              <CircleX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {labels.termsRequired}
            </>
          )}
        </p>
      </div>
      <Button type="submit" variant="mark" className="md:self-start">
        {labels.continue}
      </Button>
    </form>
  )
}
