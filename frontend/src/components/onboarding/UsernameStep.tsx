import { CircleCheck, CircleX } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import type { UsernameAvailability } from '#hooks/useUsernameAvailability'
import { cn } from '#lib/utils'
import { portfolioAddress } from '../../config'
import { texts } from '../../texts'

interface UsernameStepProps {
  username: string
  availability: UsernameAvailability
  inputRef: RefObject<HTMLInputElement | null>
  onChange: (username: string) => void
  onRetry: () => void
  onContinue: () => void
}

export function UsernameStep({
  username,
  availability,
  inputRef,
  onChange,
  onRetry,
  onContinue,
}: UsernameStepProps) {
  const [required, setRequired] = useState(false)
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
    if (status === 'available') {
      onContinue()
    } else if (status === 'checking') {
      continueRequested.current = true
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
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="username" className="font-medium">
        {labels.label}
      </label>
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
      <p className="text-sm">
        {labels.address}{' '}
        <span className="font-medium break-all">
          {portfolioAddress(username || labels.placeholder)}
        </span>
      </p>
      <p
        id="username-status"
        role="status"
        className={cn(
          'flex min-h-5 items-start gap-2 text-sm',
          (refused || required) && 'text-destructive',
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
          <Button type="button" variant="outline" className="h-10" onClick={onRetry}>
            {texts.common.retry}
          </Button>
        </>
      )}
      <Button type="submit" className="h-10">
        {labels.continue}
      </Button>
    </form>
  )
}
