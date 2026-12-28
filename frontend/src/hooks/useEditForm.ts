import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { asApiError, type ApiError } from '#api/client'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'

export type FieldErrors = Record<string, string>

export interface EditFormStatus {
  formRef: RefObject<HTMLFormElement | null>
  submit: (event: FormEvent) => void
  saving: boolean
  dirty: boolean
  outcome?: 'saved' | 'unchanged'
  failure?: ApiError
  failureMessage?: string
}

interface EditFormOptions<T> {
  initial: T | (() => T)
  isSame: (draft: T, saved: T) => boolean
  validate: (draft: T, saved: T) => FieldErrors
  save: (draft: T, saved: T) => Promise<T>
  mapServerError: (
    field: string,
    draft: T,
    saved: T,
    status: number | undefined,
    error: ApiError,
  ) => FieldErrors | undefined
  describeFailure?: (error: ApiError, draft: T) => string | undefined
  describeRefusal?: (draft: T) => string | undefined
  frozenWhileSaving?: boolean
}

export function useEditForm<T>({
  initial,
  isSame,
  validate,
  save,
  mapServerError,
  describeFailure,
  describeRefusal,
  frozenWhileSaving = false,
}: EditFormOptions<T>) {
  const [saved, setSaved] = useState<T>(initial)
  const [draft, setDraft] = useState<T>(saved)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<ApiError>()
  const [refusalMessage, setRefusalMessage] = useState<string>()
  const [outcome, setOutcome] = useState<EditFormStatus['outcome']>()
  const [saving, setSaving] = useState(false)
  const sending = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const dirty = !isSame(draft, saved)
  useUnsavedChanges(dirty)

  const change = (next: T, ...cleared: string[]) => {
    if (frozenWhileSaving && sending.current) {
      return
    }
    setDraft(next)
    setErrors((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([key]) => !cleared.includes(key))),
    )
    setFailure(undefined)
    setRefusalMessage(undefined)
    setOutcome(undefined)
  }

  const showErrors = (next: FieldErrors) => {
    flushSync(() => setErrors(next))
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending.current) {
      return
    }
    setFailure(undefined)
    setRefusalMessage(undefined)
    setOutcome(undefined)
    const problems = validate(draft, saved)
    if (Object.keys(problems).length > 0) {
      showErrors(problems)
      return
    }
    setErrors({})
    if (!dirty) {
      setOutcome('unchanged')
      return
    }
    const submitted = draft
    sending.current = true
    setSaving(true)
    try {
      const next = await save(submitted, saved)
      setSaved(next)
      setDraft((current) => (current === submitted ? next : current))
      setOutcome('saved')
    } catch (error) {
      const apiError = asApiError(error)
      const refused =
        [400, 409, 413].includes(apiError.status ?? 0) && apiError.field !== undefined
          ? mapServerError(apiError.field, submitted, saved, apiError.status, apiError)
          : undefined
      if (refused) {
        setRefusalMessage(describeRefusal?.(submitted))
        showErrors(refused)
      } else {
        setFailure(apiError)
      }
    } finally {
      sending.current = false
      setSaving(false)
    }
  }

  const failureMessage = failure ? describeFailure?.(failure, draft) : refusalMessage

  return {
    draft,
    saved,
    errors,
    change,
    formRef,
    submit,
    saving,
    dirty,
    outcome,
    failure,
    failureMessage,
  }
}
