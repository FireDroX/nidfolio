import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { asApiError, type ApiError } from '#api/client'
import {
  getProjectQuota,
  IMPORT_MAX,
  importGithubRepositories,
  listGithubRepositories,
  listProjects,
  type GithubRepository,
  type ImportResult,
} from '#api/projects'

export interface ImportOutcome {
  id: number
  name: string
  status: 'imported' | 'present' | 'refused'
  reason?: string
}

export interface ImportFailure {
  error?: ApiError
  outcomes: ImportOutcome[]
  retryable: boolean
}

interface Ready {
  status: 'ready'
  repositories: GithubRepository[]
  truncated: boolean
  maxProjects: number | null
  remaining: number | null
}

export type GithubImportState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | Ready

function toOutcome(name: string, { id, status, error }: ImportResult): ImportOutcome {
  if (status === 201) {
    return { id, name, status: 'imported' }
  }
  if (error === 'Repository already imported') {
    return { id, name, status: 'present' }
  }
  return { id, name, status: 'refused', reason: error }
}

export function useGithubImport() {
  const [state, setState] = useState<GithubImportState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [importing, setImporting] = useState(false)
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const sending = useRef<AbortController | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      listGithubRepositories(signal),
      listProjects(signal),
      getProjectQuota(signal),
    ]).then(
      ([{ repositories, truncated }, projects, { maxProjects }]) => {
        if (!signal.aborted) {
          const remaining =
            maxProjects === null ? null : Math.max(0, maxProjects - projects.length)
          setState({ status: 'ready', repositories, truncated, maxProjects, remaining })
        }
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [attempt])

  useEffect(() => () => sending.current?.abort(), [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  const cap =
    state.status === 'ready' ? Math.min(state.remaining ?? IMPORT_MAX, IMPORT_MAX) : 0

  const toggle = (id: number) => {
    if (state.status !== 'ready' || sending.current) {
      return
    }
    const next = new Set(selected)
    if (!next.delete(id)) {
      const repository = state.repositories.find((candidate) => candidate.id === id)
      if (!repository || repository.imported || next.size >= cap) {
        return
      }
      next.add(id)
    }
    setSelected(next)
  }

  const settle = (ready: Ready, results: ImportResult[]) => {
    const names = new Map(ready.repositories.map(({ id, name }) => [id, name]))
    const outcomes = results.map((result) => toOutcome(names.get(result.id) ?? '', result))
    const done = new Set(
      outcomes.filter(({ status }) => status !== 'refused').map(({ id }) => id),
    )
    const interrupted = results.filter(({ status }) => status === 503)
    if (interrupted.length === 0 && done.size > 0) {
      navigate('/projects', { state: { imported: outcomes } })
      return
    }
    const full = results.some(({ error }) => error === 'Project limit reached')
    const left = ready.remaining === null ? null : Math.max(0, ready.remaining - done.size)
    setState({
      ...ready,
      repositories: ready.repositories.map((repository) =>
        done.has(repository.id) ? { ...repository, imported: true } : repository,
      ),
      remaining: full ? 0 : left,
    })
    setSelected(new Set(interrupted.map(({ id }) => id)))
    setFailure({ outcomes, retryable: interrupted.length > 0 })
  }

  const submit = async () => {
    if (state.status !== 'ready' || sending.current) {
      return
    }
    const ids = state.repositories.filter(({ id }) => selected.has(id)).map(({ id }) => id)
    if (ids.length === 0) {
      return
    }
    const controller = new AbortController()
    sending.current = controller
    setImporting(true)
    try {
      const results = await importGithubRepositories(ids, controller.signal)
      if (!controller.signal.aborted) {
        settle(state, results)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const apiError = asApiError(error)
        const retryable = apiError.reason !== 'No GitHub account linked'
        setFailure({ error: apiError, outcomes: [], retryable })
      }
    }
    sending.current = null
    setImporting(false)
  }

  return { state, retry, selected, cap, toggle, submit, importing, failure }
}
