import { useRef, useState, type SubmitEvent } from 'react'
import { flushSync } from 'react-dom'
import { asApiError, type ApiError } from '#api/client'
import {
  REPORT_EMAIL_MAX,
  REPORT_MESSAGE_MAX,
  REPORT_REASONS,
  sendReport,
  type ReportReason,
} from '#api/reports'
import { Field } from '#components/form/Field'
import { ReportCheck } from '#components/report/ReportCheck'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { NativeSelect } from '#components/ui/native-select'
import { Textarea } from '#components/ui/textarea'
import { useReportChallenge } from '#hooks/useReportChallenge'
import { legalAddress } from '../../config'
import type { ReportTarget } from '../../report/target'
import { reportTexts, type ReportLanguage, type ReportTexts } from '../../report/texts'

const EMAIL_PATTERN =
  /^[A-Za-z0-9._+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,61}[A-Za-z0-9]$/

function failureText(error: ApiError, { errors }: ReportTexts) {
  if (error.code === 'challenge_failed') {
    return errors.challengeFailed
  }
  if (error.code === 'challenge_unavailable') {
    return errors.challengeUnavailable
  }
  if (error.kind === 'rateLimited') {
    return errors.rateLimited(error.retryAfterSeconds)
  }
  if (error.kind === 'network') {
    return errors.network
  }
  return error.field ? errors.invalid : errors.server
}

export function ReportForm({
  target,
  language,
  onSent,
}: {
  target: ReportTarget
  language: ReportLanguage
  onSent: () => void
}) {
  const texts = reportTexts[language]
  const challenge = useReportChallenge(language)
  const [reason, setReason] = useState<ReportReason | ''>('')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [unfinished, setUnfinished] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<ApiError>()
  const [refusedEmail, setRefusedEmail] = useState<string>()
  const pending = useRef(false)

  const address = email.trim()
  const length = [...message].length
  const emailRefused =
    address === refusedEmail ||
    (address !== '' && (address.length > REPORT_EMAIL_MAX || !EMAIL_PATTERN.test(address)))
  const errors = {
    reason: attempted && reason === '' ? texts.reason.required : undefined,
    message:
      length > REPORT_MESSAGE_MAX ? texts.message.tooLong(length - REPORT_MESSAGE_MAX) : undefined,
    email: attempted && emailRefused ? texts.email.invalid : undefined,
  }

  const focusInvalid = (form: HTMLFormElement) =>
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) {
      return
    }
    const form = event.currentTarget
    flushSync(() => {
      setAttempted(true)
      setUnfinished(false)
      setFailure(undefined)
    })
    if (reason === '' || length > REPORT_MESSAGE_MAX || emailRefused) {
      focusInvalid(form)
      return
    }
    if (challenge.token === undefined) {
      setUnfinished(true)
      return
    }
    pending.current = true
    setSending(true)
    try {
      await sendReport({
        portfolio: target.portfolio,
        project: target.project,
        reason,
        message: message.trim() ? message : null,
        email: address || null,
        turnstileToken: challenge.token,
      })
      onSent()
    } catch (error) {
      const apiError = asApiError(error)
      challenge.reset()
      flushSync(() => {
        setFailure(apiError)
        if (apiError.field === 'email') {
          setRefusedEmail(address)
        }
      })
      if (apiError.field === 'email') {
        focusInvalid(form)
      }
    } finally {
      pending.current = false
      setSending(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-label={texts.title} className="flex flex-col gap-4">
      <Field label={texts.reason.label} error={errors.reason}>
        {(control) => (
          <NativeSelect
            {...control}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value as ReportReason | '')}
          >
            <option value="">{texts.reason.placeholder}</option>
            {REPORT_REASONS.map((value) => (
              <option key={value} value={value}>
                {texts.reason.options[value]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field
        label={texts.message.label}
        hint={texts.message.counter(length, REPORT_MESSAGE_MAX)}
        error={errors.message}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={5}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </Field>
      <Field label={texts.email.label} hint={texts.email.hint} error={errors.email}>
        {(control) => (
          <Input
            {...control}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <a
        href={legalAddress('privacy', language)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-10 items-center self-start text-sm underline underline-offset-4"
      >
        {texts.newTab(texts.privacy)}
      </a>
      <ReportCheck challenge={challenge} texts={texts.check} />
      {unfinished && challenge.token === undefined && (
        <Alert variant="destructive">{texts.check.unfinished}</Alert>
      )}
      {failure && <Alert variant="destructive">{failureText(failure, texts)}</Alert>}
      <Button type="submit" className="h-10 aria-disabled:opacity-50" aria-disabled={sending}>
        {sending ? texts.sending : texts.submit}
      </Button>
    </form>
  )
}
