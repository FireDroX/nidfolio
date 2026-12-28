import { Image } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { removeAvatar, saveAvatar, type Profile } from '#api/profile'
import { RemoveImageDialog } from '#components/RemoveImageDialog'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { useAvatar } from '#hooks/useAvatar'
import { useBlobImage } from '#hooks/useBlobImage'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'
import { apiErrorText } from '#lib/api-error-text'
import { IMAGE_TYPES, imageFileProblem } from '#lib/image-file'
import { texts } from '../../texts'

interface AvatarSectionProps {
  profile: Profile
  saveDescribedBy?: string
  onSaved: () => void
}

const IMAGE_CLASS = 'size-18 shrink-0 rounded-full border object-cover'

function refusal(error: ApiError) {
  const labels = texts.profile.avatar
  if (error.status === 400) {
    return labels.refused
  }
  if (error.kind === 'tooLarge') {
    return labels.tooLarge
  }
  if (error.status === 409) {
    return labels.inProgress
  }
  return `${labels.notSaved} ${apiErrorText(error)}`
}

export function AvatarSection({ profile, saveDescribedBy, onSaved }: AvatarSectionProps) {
  const labels = texts.profile.avatar
  const headingId = useId()
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const current = useAvatar(profile.hasAvatar)
  const currentImage = current.state.status === 'ready' ? current.state.image : undefined
  const showCurrent = useBlobImage(currentImage)
  const [chosen, setChosen] = useState<File>()
  const showChosen = useBlobImage(chosen)
  const [displayed, setDisplayed] = useState<File>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [outcome, setOutcome] = useState<string>()
  const sending = useRef(false)
  const section = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const displayable = chosen !== undefined && chosen === displayed
  useUnsavedChanges(chosen !== undefined)

  const focusInput = () => input.current?.focus()

  const forgetChoice = () => {
    setChosen(undefined)
    if (input.current) {
      input.current.value = ''
    }
  }

  const reject = (message: string) => {
    forgetChoice()
    setError(message)
  }

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    if (sending.current) {
      return
    }
    const file = event.target.files?.[0]
    setError(undefined)
    setOutcome(undefined)
    const problem = file && imageFileProblem(file)
    if (problem) {
      reject(labels[problem])
    } else {
      setChosen(file)
    }
  }

  const cancel = () => {
    if (sending.current) {
      return
    }
    forgetChoice()
    setError(undefined)
    focusInput()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending.current || !chosen || !displayable) {
      return
    }
    sending.current = true
    setSaving(true)
    setError(undefined)
    setOutcome(undefined)
    try {
      await saveAvatar(chosen)
      onSaved()
      if (section.current?.contains(document.activeElement)) {
        focusInput()
      }
      forgetChoice()
      setOutcome(labels.saved)
      current.reload()
    } catch (failure) {
      setError(refusal(asApiError(failure)))
    } finally {
      sending.current = false
      setSaving(false)
    }
  }

  return (
    <section ref={section} className="flex flex-col gap-4 border-t pt-5">
      <h2 id={headingId}>{labels.heading}</h2>
      {current.state.status === 'loading' && (
        <p className="text-muted-foreground">{labels.loading}</p>
      )}
      {current.state.status === 'error' && (
        <>
          <Alert variant="destructive">
            {labels.loadFailed} {apiErrorText(current.state.error)}
          </Alert>
          <Button
            variant="outline"
            className="self-start"
            onClick={() => {
              current.reload()
              focusInput()
            }}
          >
            {texts.common.retry}
          </Button>
        </>
      )}
      <form
        noValidate
        onSubmit={submit}
        aria-labelledby={headingId}
        className="flex flex-col gap-4"
      >
        <div className="flex items-center gap-4">
          {currentImage ? (
            <img ref={showCurrent} alt={labels.currentAlt} className={IMAGE_CLASS} />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-18 shrink-0 place-items-center rounded-full border border-dashed border-input text-muted-foreground"
            >
              <Image />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {current.state.status === 'none' && (
              <p className="text-sm text-muted-foreground">{labels.none}</p>
            )}
            <label htmlFor={inputId} className="text-sm font-semibold">
              {labels.label}
            </label>
            <Input
              ref={input}
              id={inputId}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              onClick={(event) => saving && event.preventDefault()}
              onChange={choose}
            />
            <p id={hintId} className="text-sm text-muted-foreground">
              {labels.hint}
            </p>
          </div>
        </div>
        {error && (
          <Alert id={errorId} variant="destructive">
            {error}
          </Alert>
        )}
        <div className="flex items-center gap-4">
          {chosen && (
            <img
              ref={showChosen}
              alt={labels.previewAlt}
              className={IMAGE_CLASS}
              onLoad={() => setDisplayed(chosen)}
              onError={() => reject(labels.undisplayable)}
            />
          )}
          <div className="flex min-w-0 flex-col gap-2">
            {chosen && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  aria-disabled={saving || !displayable}
                  aria-describedby={saveDescribedBy}
                >
                  {labels.save}
                </Button>
                <Button type="button" variant="outline" aria-disabled={saving} onClick={cancel}>
                  {labels.cancel}
                </Button>
              </div>
            )}
            <p role="status" className="min-h-5 text-sm text-muted-foreground">
              {saving ? labels.saving : chosen ? labels.ready : outcome}
            </p>
          </div>
        </div>
      </form>
      <RemoveImageDialog
        labels={labels}
        remove={removeAvatar}
        present={current.state.status !== 'none'}
        disabled={saving}
        onRemoved={() => {
          current.forget()
          setError(undefined)
          setOutcome(labels.removed)
          onSaved()
        }}
        focusAfterRemoval={focusInput}
      />
    </section>
  )
}
