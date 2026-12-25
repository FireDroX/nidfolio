import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { asApiError, type ApiError } from '#api/client'
import type { Project } from '#api/projects'
import { BundleHelp } from '#components/projects/BundleHelp'
import { BundlePicker } from '#components/projects/BundlePicker'
import { FolderPicker, type RepositoryChoice } from '#components/projects/FolderPicker'
import { chosenSource } from '#components/projects/project-draft'
import { SourceChoice } from '#components/projects/SourceChoice'
import { UploadProgress } from '#components/projects/UploadProgress'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { UnconfirmedReplacementError, type ProjectBundles } from '#hooks/useProjectBundles'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'
import { UploadCancelledError, useUpload } from '#hooks/useUpload'
import { bundleErrorText, isInterrupted } from '#lib/bundle-error-text'
import { githubReasonText } from '#lib/github-reason-text'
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
  const { id, name, playable, repoUrl } = project
  const initialFiles = repoUrl?.startsWith('https://github.com/') ? 'repository' : 'zip'
  const { portfolio } = usePortfolio()
  const [open, setOpen] = useState(false)
  const [files, setFiles] = useState<'repository' | 'zip'>(initialFiles)
  const [file, setFile] = useState<File | null>(null)
  const [repository, setRepository] = useState<RepositoryChoice | null>(null)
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
  const source = chosenSource(files, file, repository)
  const fromRepository = files === 'repository'
  useUnsavedChanges(file !== null)

  const reset = () => {
    setFiles(initialFiles)
    setRepository(null)
    setFile(null)
    setFailure(undefined)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!source || upload.busy) {
      return
    }
    setFailure(undefined)
    try {
      const sent = await upload.run(async (handlers) => {
        await bundles.replace(id, source, handlers)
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
          <SourceChoice
            options={['repository', 'zip']}
            value={files}
            frozen={upload.busy}
            onChange={(next) => {
              setFiles(next)
              setFailure(undefined)
            }}
          />
          {fromRepository ? (
            <FolderPicker
              value={repository}
              preferredUrl={repoUrl}
              frozen={upload.busy}
              onChange={(next) => {
                setRepository(next)
                setFailure(undefined)
              }}
            />
          ) : (
            <>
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
            </>
          )}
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
                : bundleErrorText(refused, fromRepository)}
              {!unconfirmed &&
                playable &&
                (isInterrupted(refused) || githubReasonText(refused.reason)) &&
                ` ${labels.stillOnline}`}
            </Alert>
          )}
          <Button
            ref={submit}
            type="submit"
            className="h-10 self-start aria-disabled:opacity-50"
            aria-disabled={!source || upload.busy}
          >
            {refused ? texts.common.retry : fromRepository ? labels.folder.send : labels.send}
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
      {outcome?.ignored !== undefined && outcome.ignored.length > 0 && (
        <Alert className="wrap-anywhere">
          <p className="font-medium">{labels.ignored}</p>
          <ul className="list-disc pl-5">
            {outcome.ignored.map((ignored) => (
              <li key={ignored}>{ignored}</li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  )
}
