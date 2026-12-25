import { useCallback, useRef, useState } from 'react'
import { ApiError, asApiError, isAbortError } from '#api/client'
import {
  createProject,
  getProjectQuota,
  listProjects,
  removeProject,
  reorderProjects,
  replaceProjectBundle,
  updateProject,
  type BundleHandlers,
  type BundleProjectInput,
  type ProjectQuota,
} from '#api/projects'
import {
  createWithBundle,
  waitForServer,
  type BundleCreation,
  type Uncertainty,
} from '#components/projects/create-with-bundle'
import { LimitReachedError, useCollection } from '#hooks/useCollection'
import { isInterrupted } from '#lib/bundle-error-text'

export type BundleOutcome = Omit<BundleCreation, 'project'> & { cancelledTooLate?: boolean }

export class UnconfirmedReplacementError extends ApiError {
  constructor() {
    super('network')
  }
}

export function useProjectBundles() {
  const [quota, setQuota] = useState<ProjectQuota>()
  const [quotaStale, setQuotaStale] = useState(false)
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, BundleOutcome>>(new Map())
  const latestRead = useRef(0)
  const unconfirmed = useRef(new Set<string>())

  const readQuota = useCallback(async (signal?: AbortSignal) => {
    const read = ++latestRead.current
    try {
      const next = await getProjectQuota(signal)
      if (read === latestRead.current) {
        setQuota(next)
        setQuotaStale(false)
      }
      return next
    } catch (error) {
      if (read === latestRead.current) {
        setQuotaStale(true)
      }
      throw error
    }
  }, [])

  const refreshQuota = () => {
    readQuota().catch(() => undefined)
  }

  const [api] = useState(() => ({
    list: listProjects,
    create: createProject,
    update: updateProject,
    remove: removeProject,
    reorder: reorderProjects,
    max: async (signal?: AbortSignal) => (await readQuota(signal)).maxProjects,
    orderField: 'projects',
  }))
  const collection = useCollection(api)

  const setOutcome = (id: string, outcome?: BundleOutcome) =>
    setOutcomes((previous) => {
      const next = new Map(previous)
      if (outcome) {
        next.set(id, outcome)
      } else {
        next.delete(id)
      }
      return next
    })

  const remove = async (id: string, name: string) => {
    const result = await collection.remove(id, name)
    if (result !== 'failed') {
      setOutcome(id)
      refreshQuota()
    }
    return result
  }

  const create = async (
    input: BundleProjectInput,
    file: File,
    handlers: Required<BundleHandlers>,
    uncertainty: Uncertainty,
  ) => {
    try {
      const { project, ...outcome } = await createWithBundle(input, file, handlers, uncertainty)
      await collection.adopt(project)
      setOutcome(project.id, outcome)
      return project
    } catch (error) {
      const { status, code, field } = asApiError(error)
      if (status === 409 && code === undefined && field === undefined) {
        await collection.refresh()
        throw new LimitReachedError()
      }
      throw error
    } finally {
      refreshQuota()
    }
  }

  const confirmReplacement = async (
    id: string,
    wasPlayable: boolean,
    signal: AbortSignal,
  ): Promise<BundleOutcome> => {
    await waitForServer()
    const loaded = await collection.refresh()
    const becomingPlayableProves = !wasPlayable && !unconfirmed.current.has(id)
    if (becomingPlayableProves && loaded?.list.find((item) => item.id === id)?.playable) {
      return signal.aborted
        ? { warnings: [], cancelledTooLate: true }
        : { warnings: [], connectionLost: true }
    }
    unconfirmed.current.add(id)
    throw new UnconfirmedReplacementError()
  }

  const replace = async (id: string, file: File, handlers: Required<BundleHandlers>) => {
    setOutcome(id)
    const wasPlayable = collection.items.some((item) => item.id === id && item.playable)
    let sent = false
    try {
      const { project, warnings } = await replaceProjectBundle(id, file, {
        ...handlers,
        onSent: () => {
          sent = true
          handlers.onSent()
        },
      })
      await collection.merge(id, { playable: project.playable, source: project.source })
      setOutcome(id, { warnings })
    } catch (error) {
      const aborted = isAbortError(error)
      if (sent && (aborted || isInterrupted(asApiError(error)))) {
        setOutcome(id, await confirmReplacement(id, wasPlayable, handlers.signal))
        return
      }
      if (aborted && !wasPlayable && unconfirmed.current.has(id)) {
        throw new UnconfirmedReplacementError()
      }
      if (!aborted && asApiError(error).status === 404) {
        await collection.gone(id)
      }
      throw error
    } finally {
      refreshQuota()
    }
  }

  return {
    collection: { ...collection, remove },
    quota,
    quotaStale,
    refreshQuota,
    outcomes,
    create,
    replace,
  }
}

export type ProjectBundles = ReturnType<typeof useProjectBundles>
