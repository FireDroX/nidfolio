import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import {
  listGithubFolders,
  listGithubRepositories,
  type GithubFolders,
  type GithubRepository,
} from '#api/projects'
import { Field } from '#components/form/Field'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { NativeSelect } from '#components/ui/native-select'
import { apiErrorText } from '#lib/api-error-text'
import { githubReasonText } from '#lib/github-reason-text'
import { texts } from '../../texts'

export interface RepositoryChoice {
  repositoryId: number
  url: string
  folder: string | null
}

interface Load<T> {
  data?: T
  error?: ApiError
}

interface FolderPickerProps {
  value: RepositoryChoice | null
  preferredUrl?: string | null
  error?: string
  frozen: boolean
  onChange: (value: RepositoryChoice | null) => void
}

export function FolderPicker({ value, preferredUrl, error, frozen, onChange }: FolderPickerProps) {
  const labels = texts.projects.bundle.folder
  const [attempt, setAttempt] = useState(0)
  const [list, setList] = useState<Load<GithubRepository[]>>({})
  const [found, setFound] = useState<Load<GithubFolders> & { id?: number }>({})
  const container = useRef<HTMLDivElement>(null)
  const latest = useRef({ value, preferredUrl, onChange })
  const id = value?.repositoryId
  const current = found.id === id ? found : {}
  const failure = list.error ?? current.error

  useLayoutEffect(() => {
    latest.current = { value, preferredUrl, onChange }
  })

  useEffect(() => {
    const controller = new AbortController()
    listGithubRepositories(controller.signal).then(
      ({ repositories }) => {
        if (controller.signal.aborted) {
          return
        }
        setList({ data: repositories })
        const { value, preferredUrl, onChange } = latest.current
        const match = repositories.find(({ url }) => url === preferredUrl)
        if (!value && match) {
          onChange({ repositoryId: match.id, url: match.url, folder: null })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setList({ error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (id === undefined) {
      return
    }
    const controller = new AbortController()
    listGithubFolders(id, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) {
          return
        }
        setFound({ id, data })
        const { value, onChange } = latest.current
        if (value && (value.folder === null || !data.folders.includes(value.folder))) {
          onChange({ ...value, folder: data.folders[0] ?? null })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setFound({ id, error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [id, attempt])

  const retry = () => {
    container.current?.focus()
    setList((previous) => ({ data: previous.data }))
    setFound({})
    setAttempt((previous) => previous + 1)
  }

  const choose = (repositoryId: number) => {
    const repository = list.data?.find((candidate) => candidate.id === repositoryId)
    onChange(repository ? { repositoryId, url: repository.url, folder: null } : null)
  }

  const folders = current.data?.folders

  return (
    <div ref={container} tabIndex={-1} className="flex w-full min-w-0 flex-col gap-3">
      <p role="status" className="text-sm empty:sr-only">
        {!failure &&
          (!list.data ? labels.loading : id !== undefined && !current.data && labels.searching)}
      </p>
      {list.data?.length === 0 && <p className="text-sm">{labels.empty}</p>}
      {error && !list.data?.length && (
        <p data-invalid tabIndex={-1} className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] items-start gap-4 empty:hidden">
        {list.data !== undefined && list.data.length > 0 && (
          <Field label={labels.repository} error={error}>
            {(control) => (
              <NativeSelect
                {...control}
                aria-disabled={frozen || undefined}
                value={id ?? ''}
                onChange={(event) => !frozen && choose(Number(event.target.value))}
              >
                <option value="">{labels.choose}</option>
                {list.data!.map((repository) => (
                  <option key={repository.id} value={repository.id}>
                    {repository.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        )}
        {value && folders !== undefined && folders.length > 0 && (
          <Field
            label={labels.folder}
            hint={current.data!.truncated ? `${labels.hint} ${labels.truncated}` : labels.hint}
          >
            {(control) => (
              <NativeSelect
                {...control}
                aria-disabled={frozen || undefined}
                value={value.folder ?? ''}
                onChange={(event) => !frozen && onChange({ ...value, folder: event.target.value })}
              >
                {folders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder || labels.root}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        )}
      </div>
      {folders?.length === 0 && <Alert>{labels.none}</Alert>}
      {failure && (
        <>
          <Alert variant="destructive">
            {githubReasonText(failure.reason) ?? apiErrorText(failure)} {labels.orZip}
          </Alert>
          <Button type="button" variant="outline" className="self-start" onClick={retry}>
            {texts.common.retry}
          </Button>
        </>
      )}
    </div>
  )
}
