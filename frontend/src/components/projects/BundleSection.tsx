import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { asApiError, type ApiError } from '#api/client'
import type { Project } from '#api/projects'
import { BundleHelp } from '#components/projects/BundleHelp'
import { BundlePicker } from '#components/projects/BundlePicker'
import { UploadProgress } from '#components/projects/UploadProgress'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { UnconfirmedReplacementError, type ProjectBundles } from '#hooks/useProjectBundles'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'
import { UploadCancelledError, useUpload } from '#hooks/useUpload'
import { bundleErrorText, isInterrupted } from '#lib/bundle-error-text'
import { missingPageReason } from '#lib/project-page'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

interface BundleSectionProps {
  project: Project
  bundles: ProjectBundles
  maxBytes: number
}

export function BundleSection({ project, bundles, maxBytes }: BundleSectionProps) {
  const labels = texts.projects.bundle
  const { id, name, playable } = project
  const { portfolio } = usePortfolio()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [failure, setFailure] = useState<ApiError>()
  const upload = useUpload()
  const section = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const outcome = bundles.outcomes.get(id)
  const cancelled = failure instanceof UploadCancelledError
  const refused = cancelled ? undefined : failure
  const unconfirmed = refused instanceof UnconfirmedReplacementError
  const action = playable ? labels.replace : labels.open
  const noPage = missingPageReason(portfolio, project) !== undefined
  useUnsavedChanges(file !== null)

  const reset = () => {
    setFile(null)
    setFailure(undefined)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!file || upload.busy) {
      return
    }
    setFailure(undefined)
    try {
      const sent = await upload.run(async (handlers) => {
        await bundles.replace(id, file, handlers)
        return true
      })
      if (!sent) {
        return
      }
      const focused = section.current?.contains(document.activeElement)
      flushSync(() => {
        setOpen(false)
        reset()
      })
      if (focused) {
        toggle.current?.focus()
      }
    } catch (error) {
      setFailure(asApiError(error))
    }
  }

  return (
    <div ref={section} className="flex flex-col items-start gap-2">
      <Button
        ref={toggle}
        type="button"
        variant="outline"
        className="h-10 aria-disabled:opacity-50"
        aria-label={texts.list.action(action, name)}
        aria-expanded={open}
        aria-disabled={upload.busy}
        onClick={() => {
          if (!upload.busy) {
            reset()
            setOpen(!open)
          }
        }}
      >
        {action}
      </Button>
      {open && (
        <form
          noValidate
          onSubmit={send}
          aria-label={texts.list.action(action, name)}
          className="flex w-full flex-col gap-3"
        >
          {playable && <p className="text-sm">{labels.currentStays}</p>}
          <BundlePicker
            label={labels.field}
            file={file}
            maxBytes={maxBytes}
            frozen={upload.busy}
            onChange={(next) => {
              setFile(next)
              setFailure(undefined)
            }}
          />
          <BundleHelp maxBytes={maxBytes} />
          <UploadProgress
            state={upload.state}
            onCancel={upload.cancel}
            onCancelGone={() => submit.current?.focus()}
          />
          <p role="status" className="text-sm empty:sr-only">
            {cancelled && (playable ? labels.cancelledReplace : labels.cancelled)}
          </p>
          {refused && (
            <Alert variant="destructive" className="wrap-anywhere">
              {unconfirmed
                ? noPage
                  ? labels.unconfirmedNoPage
                  : labels.unconfirmed
                : bundleErrorText(refused)}
              {!unconfirmed && playable && isInterrupted(refused) && ` ${labels.stillOnline}`}
            </Alert>
          )}
          <Button
            ref={submit}
            type="submit"
            className="h-10 self-start aria-disabled:opacity-50"
            aria-disabled={!file || upload.busy}
          >
            {refused ? texts.common.retry : labels.send}
          </Button>
        </form>
      )}
      <p role="status" className="text-sm empty:sr-only">
        {outcome &&
          (outcome.cancelledTooLate
            ? labels.cancelledTooLate
            : outcome.connectionLost
              ? noPage
                ? labels.connectionLostNoPage
                : labels.connectionLost
              : outcome.cancelFailed
                ? labels.cancelFailed
                : noPage
                  ? labels.done
                  : labels.doneTryIt)}
      </p>
      {outcome && outcome.warnings.length > 0 && (
        <Alert className="wrap-anywhere">
          <p className="font-medium">{labels.warnings.title}</p>
          <ul className="list-disc pl-5">
            {outcome.warnings.map((warning, index) => (
              <li key={index}>{labels.warnings.item(warning.file, warning.url)}</li>
            ))}
          </ul>
          <p>{labels.warnings.fix}</p>
        </Alert>
      )}
    </div>
  )
}
