import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ApiError, asApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../texts'

type Id = string | number

interface CollectionApi<T extends { id: Id }, Input, Patch> {
  list: (signal?: AbortSignal) => Promise<T[]>
  create: (input: Input) => Promise<T>
  update: (id: T['id'], patch: Patch) => Promise<T>
  remove: (id: T['id']) => Promise<void>
  reorder: (ids: T['id'][]) => Promise<T[]>
  max: number | ((signal?: AbortSignal) => Promise<number | null>)
  orderField: string
}

type CollectionState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; error: ApiError }

interface CollectionNotice {
  role: 'status' | 'alert'
  message: string
}

export class LimitReachedError extends ApiError {
  constructor() {
    super('unexpected', 400)
  }
}

const idsOf = <T extends { id: Id }>(items: T[]): T['id'][] => items.map((item) => item.id)

function sortLike<T extends { id: Id }>(items: T[], ids: T['id'][]) {
  const rank = ({ id }: T) => (ids.includes(id) ? ids.indexOf(id) : ids.length)
  return [...items].sort((first, second) => rank(first) - rank(second))
}

const load = <T extends { id: Id }, Input, Patch>(
  { list, max }: CollectionApi<T, Input, Patch>,
  signal?: AbortSignal,
) => Promise.all([list(signal), typeof max === 'number' ? max : max(signal)])

const isGone = (error: unknown) => asApiError(error).status === 404

export function useCollection<T extends { id: Id }, Input, Patch>(
  api: CollectionApi<T, Input, Patch>,
) {
  const [state, setState] = useState<CollectionState>({ status: 'loading' })
  const [items, setItems] = useState<T[]>([])
  const [max, setMax] = useState<number | null>(null)
  const [overrides, setOverrides] = useState<ReadonlyMap<T['id'], Partial<T>>>(new Map())
  const [notice, setNotice] = useState<CollectionNotice>()
  const [attempt, setAttempt] = useState(0)
  const [revision, setRevision] = useState(0)
  const latest = useRef<T[]>([])
  const confirmed = useRef<T['id'][]>([])
  const pending = useRef(overrides)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const orderQueued = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    load(api, controller.signal).then(
      ([list, limit]) => {
        if (!controller.signal.aborted) {
          latest.current = list
          confirmed.current = idsOf(list)
          setItems(list)
          setMax(limit)
          setState({ status: 'ready' })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [api, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  const commit = (next: T[], { isConfirmed = true } = {}) => {
    const focused = document.activeElement
    latest.current = next
    flushSync(() => {
      setItems(next)
      if (isConfirmed) {
        setRevision((previous) => previous + 1)
      }
    })
    if (document.activeElement === document.body && focused instanceof HTMLElement) {
      if (focused.isConnected) {
        focused.focus()
      }
    }
  }

  const enqueue = <R>(task: () => Promise<R>) => {
    const result = queue.current.then(task)
    queue.current = result.catch(() => undefined)
    return result
  }

  const reload = async () => {
    const [list, limit] = await load(api)
    const unsent = orderQueued.current ? idsOf(latest.current) : undefined
    confirmed.current = idsOf(list)
    setMax(limit)
    commit(unsent ? sortLike(list, unsent) : list)
    return { list, limit }
  }

  const override = (id: T['id'], patch: Partial<T>) => {
    const next = new Map(pending.current)
    if (Object.keys(patch).length > 0) {
      next.set(id, patch)
    } else {
      next.delete(id)
    }
    pending.current = next
    setOverrides(next)
  }

  const release = (id: T['id'], key: keyof T) => {
    const rest = { ...pending.current.get(id) } as Partial<T>
    delete rest[key]
    override(id, rest)
  }

  const isPending = (id: T['id'], key: keyof T) => key in (pending.current.get(id) ?? {})

  const drop = (id: T['id']) => {
    confirmed.current = confirmed.current.filter((other) => other !== id)
    commit(latest.current.filter((item) => item.id !== id))
  }

  const forget = async (id: T['id']) => {
    await reload().catch(() => drop(id))
    setNotice({ role: 'status', message: texts.collection.gone })
  }

  const sendOrder = async (onRollback: () => void) => {
    orderQueued.current = false
    const order = idsOf(latest.current)
    if (order.join() === confirmed.current.join()) {
      return
    }
    try {
      const saved = new Map((await api.reorder(order)).map((item) => [item.id, item]))
      confirmed.current = order
      commit(latest.current.map((item) => saved.get(item.id) ?? item))
    } catch (error) {
      const failure = asApiError(error)
      orderQueued.current = false
      onRollback()
      commit(sortLike(latest.current, confirmed.current), { isConfirmed: false })
      let reason = apiErrorText(failure)
      if (failure.status === 400 && failure.field === api.orderField) {
        reason = await reload().then(
          () => texts.collection.stale,
          (reloadError: unknown) => apiErrorText(asApiError(reloadError)),
        )
      }
      setNotice({ role: 'alert', message: texts.collection.orderFailed(reason) })
    }
  }

  const reorder = (next: T[], onRollback: () => void) => {
    setNotice(undefined)
    commit(sortLike(latest.current, idsOf(next)), { isConfirmed: false })
    if (!orderQueued.current) {
      orderQueued.current = true
      void enqueue(() => sendOrder(onRollback))
    }
  }

  const create = (input: Input) => {
    setNotice(undefined)
    return enqueue(async () => {
      try {
        const item = await api.create(input)
        confirmed.current = [...confirmed.current, item.id]
        commit([...latest.current, item])
        return item
      } catch (error) {
        const failure = asApiError(error)
        if (failure.status === 400 && failure.field === undefined) {
          const loaded = await reload().catch(() => undefined)
          if (loaded && loaded.limit !== null && loaded.list.length >= loaded.limit) {
            throw new LimitReachedError()
          }
        }
        if (failure.status === 409 && failure.field === undefined) {
          await reload().catch(() => undefined)
          throw new LimitReachedError()
        }
        throw failure
      }
    })
  }

  const update = (id: T['id'], patch: Patch) => {
    setNotice(undefined)
    return enqueue(async () => {
      try {
        const saved = await api.update(id, patch)
        commit(latest.current.map((item) => (item.id === id ? saved : item)))
        return saved
      } catch (error) {
        if (isGone(error)) {
          await forget(id)
        }
        throw error
      }
    })
  }

  const toggle = (
    id: T['id'],
    patch: Patch & Partial<T>,
    describeFailure: (reason: string) => string,
  ) => {
    const key = Object.keys(patch)[0] as keyof T
    if (isPending(id, key)) {
      return
    }
    setNotice(undefined)
    override(id, { ...pending.current.get(id), ...patch })
    void enqueue(async () => {
      try {
        const saved = await api.update(id, patch)
        commit(latest.current.map((item) => (item.id === id ? saved : item)))
      } catch (error) {
        const failure = asApiError(error)
        if (isGone(failure)) {
          await forget(id)
        } else {
          setNotice({ role: 'alert', message: describeFailure(apiErrorText(failure)) })
        }
      }
      release(id, key)
    })
  }

  const remove = (id: T['id'], name: string) => {
    setNotice(undefined)
    return enqueue(async () => {
      try {
        await api.remove(id)
      } catch (error) {
        if (isGone(error)) {
          await forget(id)
          return 'gone' as const
        }
        const reason = apiErrorText(asApiError(error))
        setNotice({ role: 'alert', message: texts.collection.removeFailed(name, reason) })
        return 'failed' as const
      }
      drop(id)
      return 'removed' as const
    })
  }

  const adopt = (item: T) =>
    enqueue(async () => {
      const known = latest.current.some((other) => other.id === item.id)
      if (!known) {
        confirmed.current = [...confirmed.current, item.id]
      }
      commit(
        known
          ? latest.current.map((other) => (other.id === item.id ? item : other))
          : [...latest.current, item],
      )
    })

  const merge = (id: T['id'], patch: Partial<T>) =>
    enqueue(async () => {
      commit(latest.current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
    })

  const refresh = () => enqueue(() => reload().catch(() => undefined))

  const gone = (id: T['id']) => enqueue(() => forget(id))

  const shown = items.map((item) =>
    overrides.has(item.id) ? { ...item, ...overrides.get(item.id) } : item,
  )

  return {
    state,
    retry,
    items: shown,
    notice,
    max,
    revision,
    create,
    update,
    toggle,
    isPending,
    remove,
    reorder,
    adopt,
    merge,
    refresh,
    gone,
  }
}

export type Collection<T extends { id: Id }, Input, Patch> = ReturnType<
  typeof useCollection<T, Input, Patch>
>
