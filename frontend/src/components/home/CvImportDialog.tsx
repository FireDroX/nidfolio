import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { asApiError } from '#api/client'
import { CV_MAX_BYTES, importCv } from '#api/cv-imports'
import { Field } from '#components/form/Field'
import { UploadProgress } from '#components/projects/UploadProgress'
import { Alert, alertVariants } from '#components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#components/ui/alert-dialog'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { UploadCancelledError, useUpload } from '#hooks/useUpload'
import { cvFileError } from '#lib/cv-file'
import { cvImportErrorText } from '#lib/cv-import-error-text'
import { formatBytes } from '#lib/format-bytes'
import { legalAddress } from '../../config'
import { texts } from '../../texts'

interface CvImportDialogProps {
  model: string
  onImported: () => void
}

export function CvImportDialog({ model, onImported }: CvImportDialogProps) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string>()
  const [consent, setConsent] = useState(false)
  const [consentMissing, setConsentMissing] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [cancelled, setCancelled] = useState<string>()
  const [done, setDone] = useState(false)
  const upload = useUpload()
  const input = useRef<HTMLInputElement>(null)
  const checkbox = useRef<HTMLInputElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const confirmation = useRef<HTMLParagraphElement>(null)
  const latestChoice = useRef(0)
  const fullySent = useRef(false)
  const sentDataId = useId()
  const consentErrorId = useId()
  const labels = texts.cvImport

  useEffect(() => {
    if (done) {
      confirmation.current?.focus()
    }
  }, [done])

  const clearOutcome = () => {
    setFailure(undefined)
    setCancelled(undefined)
  }

  const openOrClose = (next: boolean) => {
    if (upload.busy) {
      return
    }
    if (next) {
      latestChoice.current += 1
      setFile(null)
      setFileError(undefined)
      setConsent(false)
      setConsentMissing(false)
      setDone(false)
      clearOutcome()
    }
    setOpen(next)
  }

  const focusFile = (event: Event) => {
    event.preventDefault()
    input.current?.focus()
  }

  const choose = async (chosen: File | undefined) => {
    if (!chosen || upload.busy) {
      return
    }
    const choice = ++latestChoice.current
    setFile(null)
    setFileError(undefined)
    clearOutcome()
    const problem = await cvFileError(chosen)
    if (choice !== latestChoice.current) {
      return
    }
    if (problem && input.current) {
      input.current.value = ''
    }
    setFile(problem ? null : chosen)
    setFileError(problem)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (upload.busy) {
      return
    }
    setConsentMissing(!consent)
    if (!file) {
      setFileError((problem) => problem ?? labels.missingFile)
      input.current?.focus()
      return
    }
    if (!consent) {
      checkbox.current?.focus()
      return
    }
    clearOutcome()
    try {
      const imported = await upload.run(({ signal, onProgress, onSent }) => {
        fullySent.current = false
        return importCv(file, {
          signal,
          onProgress: (sentBytes, totalBytes) => {
            fullySent.current = false
            onProgress(sentBytes, totalBytes)
          },
          onSent: () => {
            fullySent.current = true
            onSent()
          },
        })
      })
      if (imported) {
        setDone(true)
        onImported()
      }
    } catch (error) {
      if (error instanceof UploadCancelledError) {
        setCancelled(fullySent.current ? labels.cancelledTooLate : labels.cancelled)
      } else {
        setFailure(cvImportErrorText(asApiError(error), fullySent.current))
      }
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={openOrClose}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline">
          {labels.open}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onOpenAutoFocus={focusFile}>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.description}</AlertDialogDescription>
        </div>
        {done ? (
          <>
            <p ref={confirmation} tabIndex={-1} className={alertVariants()}>
              {labels.sent}
            </p>
            <div className="flex flex-wrap justify-between gap-3">
              <AlertDialogCancel asChild>
                <Button type="button" variant="outline">
                  {labels.close}
                </Button>
              </AlertDialogCancel>
              <Button asChild variant="mark">
                <Link to="/cv-import">{labels.compare}</Link>
              </Button>
            </div>
          </>
        ) : (
          <form noValidate onSubmit={send} className="flex min-w-0 flex-col gap-4">
            <Field
              label={labels.field}
              hint={labels.hint(formatBytes(CV_MAX_BYTES, 1024))}
              error={fileError}
            >
              {(control) => (
                <Input
                  {...control}
                  ref={input}
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  aria-disabled={upload.busy || undefined}
                  onClick={(event) => {
                    if (upload.busy) {
                      event.preventDefault()
                    } else {
                      event.currentTarget.value = ''
                    }
                  }}
                  onChange={(event) => void choose(event.target.files?.[0])}
                />
              )}
            </Field>
            <p role="status" className="text-sm wrap-anywhere empty:sr-only">
              {file && texts.projects.bundle.chosen(file.name, formatBytes(file.size, 1024))}
            </p>
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
                <input
                  ref={checkbox}
                  type="checkbox"
                  required
                  className="size-5 shrink-0 accent-primary"
                  checked={consent}
                  aria-disabled={upload.busy || undefined}
                  aria-invalid={consentMissing}
                  aria-describedby={
                    consentMissing ? `${sentDataId} ${consentErrorId}` : sentDataId
                  }
                  onChange={(event) => {
                    if (!upload.busy) {
                      setConsent(event.target.checked)
                      setConsentMissing(false)
                    }
                  }}
                />
                <span className="min-w-0 wrap-anywhere">{labels.consent(model)}</span>
              </label>
              <p id={sentDataId} className="text-sm text-muted-foreground">
                {labels.sentData}
              </p>
              <a
                href={legalAddress('privacy')}
                target="_blank"
                rel="noreferrer"
                aria-label={texts.legal.newTab(labels.privacy)}
                className="text-sm underline underline-offset-3"
              >
                {labels.privacy}
              </a>
              {consentMissing && (
                <p id={consentErrorId} className="text-sm font-semibold text-destructive">
                  {labels.consentRequired}
                </p>
              )}
            </div>
            <p className="text-sm">{labels.wait}</p>
            <UploadProgress
              state={upload.state}
              labels={{ ...texts.projects.bundle, ...labels.upload }}
              onCancel={upload.cancel}
              onCancelGone={() => submit.current?.focus()}
            />
            <p role="status" className="text-sm empty:sr-only">
              {cancelled}
            </p>
            {failure && (
              <Alert variant="destructive">
                {failure} {labels.unchanged}
              </Alert>
            )}
            <div className="flex flex-wrap justify-between gap-3">
              <AlertDialogCancel asChild>
                <Button type="button" variant="outline" aria-disabled={upload.busy}>
                  {texts.collection.cancel}
                </Button>
              </AlertDialogCancel>
              <Button ref={submit} type="submit" variant="mark" aria-disabled={upload.busy}>
                {failure ? texts.common.retry : labels.send}
              </Button>
            </div>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
