import { useCallback, useRef, useState } from 'react'
import { asApiError, isAbortError } from '#api/client'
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
  type BundleCreation,
  type Uncertainty,
} from '#components/projects/create-with-bundle'
import { LimitReachedError, useCollection } from '#hooks/useCollection'

export type BundleOutcome = Omit<BundleCreation, 'project'>

export function useProjectBundles() {
  const [quota, setQuota] = useState<ProjectQuota>()
  const [quotaStale, setQuotaStale] = useState(false)
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, BundleOutcome>>(new Map())
  const latestRead = useRef(0)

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

  const replace = async (id: string, file: File, handlers: Required<BundleHandlers>) => {
    setOutcome(id)
    try {
      const { project, warnings } = await replaceProjectBundle(id, file, handlers)
      await collection.merge(id, { playable: project.playable, source: project.source })
      setOutcome(id, { warnings })
    } catch (error) {
      if (!isAbortError(error) && asApiError(error).status === 404) {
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
