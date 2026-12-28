import { Fragment, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import type { ApiError } from '#api/client'
import { IMPORT_MAX, type GithubRepository } from '#api/projects'
import { EmptyState } from '#components/EmptyState'
import { ImportOutcomes } from '#components/projects/ImportOutcomes'
import { Alert } from '#components/ui/alert'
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

  const meta = [
    language,
    pushedAt && labels.updated(DATE_FORMAT.format(new Date(pushedAt))),
    imported && labels.imported,
  ].filter(Boolean)

  return (
    <li className="min-w-0 border-b">
      <label
        className={cn(
          'grid grid-cols-[20px_minmax(0,1fr)] gap-x-3.5 py-3',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-card/60',
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5 size-5 scroll-mb-32 accent-primary"
          checked={checked}
          disabled={disabled}
          aria-labelledby={nameId}
          aria-describedby={detailsId}
          onChange={onToggle}
        />
        <span className="flex min-w-0 flex-col gap-1">
          <span id={nameId} className="font-semibold wrap-anywhere">
            {name}
          </span>
          <span id={detailsId} className="flex flex-col gap-1">
            {meta.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {meta.map((part, index) => (
                  <Fragment key={index}>
                    {index > 0 && (
                      <>
                        {' '}
                        <span aria-hidden>·</span>{' '}
                      </>
                    )}
                    <span>{part}</span>
                  </Fragment>
                ))}
              </span>
            )}{' '}
            {description && <span className="text-control wrap-anywhere">{description}</span>}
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
    <div className="flex max-w-176 min-w-0 flex-col gap-6">
      <Link
        to="/projects"
        className="flex min-h-11 items-center gap-2 self-start text-primary underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4.5" />
        {labels.back}
      </Link>
      <h1 ref={heading} tabIndex={-1}>
        {labels.title}
      </h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      {state.status === 'loading' && (
        <p role="status" className="text-muted-foreground">
          {labels.loading}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <Alert variant="destructive">{errorText(state.error)}</Alert>
          <Button type="button" className="self-start" onClick={retryLoad}>
            {texts.common.retry}
          </Button>
        </>
      )}
      {state.status === 'ready' && state.repositories.length === 0 && (
        <>
          <EmptyState>
            <p>{labels.empty}</p>
          </EmptyState>
          <Button asChild variant="outline" className="self-start">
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
              className="flex flex-col gap-2 border-l-4 border-destructive bg-card px-3.5 py-3 text-sm"
            >
              <p id={messageId} className="font-medium text-destructive">
                {failureText(failure)}
              </p>
              {failure.outcomes.length > 0 && <ImportOutcomes outcomes={failure.outcomes} />}
              {failure.retryable && selected.size > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="self-start"
                  aria-disabled={importing}
                  onClick={() => void submit()}
                >
                  {texts.common.retry}
                </Button>
              )}
            </div>
          )}
          <p id={quotaId} className="font-semibold">
            {quotaText(state.remaining, state.maxProjects)}
          </p>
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
              <ul className="border-t empty:hidden">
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
            {shown.length === 0 && (
              <EmptyState>
                <p role="status">{labels.noMatch}</p>
              </EmptyState>
            )}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t bg-background py-3">
              <p role="status" className="min-w-0 text-sm">
                {importing ? labels.importing : labels.selected(selected.size, cap)}
              </p>
              <Button
                type="submit"
                variant="mark"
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
