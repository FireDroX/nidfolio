import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type { ApiError } from '#api/client'
import { IMPORT_MAX, type GithubRepository } from '#api/projects'
import { ImportOutcomes } from '#components/projects/ImportOutcomes'
import { Alert } from '#components/ui/alert'
import { Badge } from '#components/ui/badge'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'
import { Label } from '#components/ui/label'
import { useGithubImport, type ImportFailure } from '#hooks/useGithubImport'
import { usePageTitle } from '#hooks/usePageTitle'
import { apiErrorText } from '#lib/api-error-text'
import { githubReasonText } from '#lib/github-reason-text'
import { cn } from '#lib/utils'
import { texts } from '../texts'

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })

const searchable = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const errorText = (error: ApiError) => githubReasonText(error.reason) ?? apiErrorText(error)

function failureText({ error, retryable }: ImportFailure) {
  const labels = texts.githubImport
  if (!error) {
    return retryable ? labels.interrupted : labels.nothingImported
  }
  const uncertain = error.kind === 'network' || error.kind === 'server'
  return uncertain ? `${errorText(error)} ${labels.uncertain}` : errorText(error)
}

function quotaText(remaining: number | null, max: number | null) {
  const labels = texts.githubImport
  if (remaining === 0) {
    return labels.full
  }
  const places = remaining !== null && max !== null ? labels.quota(remaining, max) : ''
  const perImport =
    remaining === null || remaining > IMPORT_MAX ? labels.perImport(IMPORT_MAX) : ''
  return `${places} ${perImport}`.trim()
}

interface RepositoryRowProps {
  repository: GithubRepository
  checked: boolean
  disabled: boolean
  onToggle: () => void
}

function RepositoryRow({ repository, checked, disabled, onToggle }: RepositoryRowProps) {
  const nameId = useId()
  const detailsId = useId()
  const labels = texts.githubImport
  const { name, description, language, pushedAt, imported } = repository

  return (
    <li className="min-w-0 border-b py-1">
      <label
        className={cn(
          'group flex min-h-10 items-start gap-3 rounded-lg px-2 py-2',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-muted has-checked:bg-muted',
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 scroll-mb-32 accent-primary"
          checked={checked}
          disabled={disabled}
          aria-labelledby={nameId}
          aria-describedby={detailsId}
          onChange={onToggle}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span id={nameId} className="font-medium wrap-anywhere">
            {name}
          </span>
          <span
            id={detailsId}
            className={cn(
              'flex flex-col gap-1 text-sm text-muted-foreground',
              !disabled && 'group-hover:text-foreground group-has-checked:text-foreground',
            )}
          >
            {imported && <Badge variant="secondary">{labels.imported}</Badge>}
            {description && <span className="wrap-anywhere">{description}</span>}{' '}
            <span className="flex flex-wrap gap-x-3">
              {language && <span>{language}</span>}
              {pushedAt && <span>{labels.updated(DATE_FORMAT.format(new Date(pushedAt)))}</span>}
            </span>
          </span>
        </span>
      </label>
    </li>
  )
}

export function GithubImportPage() {
  const { state, retry, selected, cap, toggle, submit, importing, failure } = useGithubImport()
  const [search, setSearch] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const messageId = useId()
  const quotaId = useId()
  const searchId = useId()
  const labels = texts.githubImport
  usePageTitle(labels.title)

  useEffect(() => {
    if (failure) {
      panel.current?.focus()
    }
  }, [failure])

  const retryLoad = () => {
    heading.current?.focus()
    retry()
  }

  const start = (event: FormEvent) => {
    event.preventDefault()
    void submit()
  }

  const wanted = searchable(search.trim())
  const shown =
    state.status === 'ready'
      ? state.repositories.filter(({ name }) => searchable(name).includes(wanted))
      : []

  return (
    <div className="flex max-w-3xl min-w-0 flex-col gap-6">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">
        {labels.title}
      </h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      <Link
        to="/projects"
        className="flex min-h-10 items-center self-start text-primary underline underline-offset-4"
      >
        {labels.back}
      </Link>
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <Alert variant="destructive">{errorText(state.error)}</Alert>
          <Button type="button" className="h-10 self-start" onClick={retryLoad}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && state.repositories.length === 0 && (
        <>
          <p>{labels.empty}</p>
          <Button asChild variant="outline" className="h-10 self-start">
            <Link to="/projects">{labels.addByHand}</Link>
          </Button>
        </>
      )}
      {state.status === 'ready' && state.repositories.length > 0 && (
        <>
          {failure && (
            <div
              ref={panel}
              tabIndex={-1}
              role="group"
              aria-labelledby={messageId}
              className="flex flex-col gap-2 rounded-lg border p-3 text-sm"
            >
              <p id={messageId} className="font-medium text-destructive">
                {failureText(failure)}
              </p>
              {failure.outcomes.length > 0 && <ImportOutcomes outcomes={failure.outcomes} />}
              {failure.retryable && selected.size > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 self-start aria-disabled:opacity-50"
                  aria-disabled={importing}
                  onClick={() => void submit()}
                >
                  {texts.common.retry}
                </Button>
              )}
            </div>
          )}
          <p id={quotaId}>{quotaText(state.remaining, state.maxProjects)}</p>
          <div className="flex flex-col gap-2">
            <Label htmlFor={searchId}>{labels.search}</Label>
            <Input
              id={searchId}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {state.truncated && <p className="text-sm text-muted-foreground">{labels.truncated}</p>}
          <form onSubmit={start} className="flex min-w-0 flex-col gap-3">
            <fieldset aria-describedby={quotaId} className="min-w-0">
              <legend className="sr-only">{labels.list}</legend>
              <ul>
                {shown.map((repository) => (
                  <RepositoryRow
                    key={repository.id}
                    repository={repository}
                    checked={selected.has(repository.id)}
                    disabled={
                      repository.imported || (!selected.has(repository.id) && selected.size >= cap)
                    }
                    onToggle={() => toggle(repository.id)}
                  />
                ))}
              </ul>
            </fieldset>
            {shown.length === 0 && <p role="status">{labels.noMatch}</p>}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t bg-background py-3">
              <p role="status" className="min-w-0 text-sm">
                {importing ? labels.importing : labels.selected(selected.size, cap)}
              </p>
              <Button
                type="submit"
                className="h-10 aria-disabled:opacity-50"
                aria-disabled={importing || selected.size === 0}
              >
                {labels.submit}
              </Button>
            </div>
          </form>
        </>
      )}
    </div>
  )
}
