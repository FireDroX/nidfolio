import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ApiError, asApiError } from '#api/client'
import { apiErrorText } from '#lib/api-error-text'
import { texts } from '../texts'

interface CollectionApi<T, Input, Patch> {
  list: (signal?: AbortSignal) => Promise<T[]>
  create: (input: Input) => Promise<T>
  update: (id: number, patch: Patch) => Promise<T>
  remove: (id: number) => Promise<void>
  reorder: (ids: number[]) => Promise<T[]>
  max: number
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

const idsOf = (items: { id: number }[]) => items.map((item) => item.id)

function sortLike<T extends { id: number }>(items: T[], ids: number[]) {
  const rank = ({ id }: T) => (ids.includes(id) ? ids.indexOf(id) : ids.length)
  return [...items].sort((first, second) => rank(first) - rank(second))
}

const isGone = (error: unknown) => asApiError(error).status === 404

export function useCollection<T extends { id: number }, Input, Patch>(
  api: CollectionApi<T, Input, Patch>,
) {
  const [state, setState] = useState<CollectionState>({ status: 'loading' })
  const [items, setItems] = useState<T[]>([])
  const [notice, setNotice] = useState<CollectionNotice>()
  const [attempt, setAttempt] = useState(0)
  const latest = useRef<T[]>([])
  const confirmed = useRef<number[]>([])
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const orderQueued = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    api.list(controller.signal).then(
      (list) => {
        if (!controller.signal.aborted) {
          latest.current = list
          confirmed.current = idsOf(list)
          setItems(list)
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

  const commit = (next: T[]) => {
    const focused = document.activeElement
    latest.current = next
    flushSync(() => setItems(next))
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
    const list = await api.list()
    const unsent = orderQueued.current ? idsOf(latest.current) : undefined
    confirmed.current = idsOf(list)
    commit(unsent ? sortLike(list, unsent) : list)
    return list
  }

  const drop = (id: number) => {
    confirmed.current = confirmed.current.filter((other) => other !== id)
    commit(latest.current.filter((item) => item.id !== id))
  }

  const forget = async (id: number) => {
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
      commit(sortLike(latest.current, confirmed.current))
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
    commit(next)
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
          const list = await reload().catch(() => undefined)
          if (list && list.length >= api.max) {
            throw new LimitReachedError()
          }
        }
        throw failure
      }
    })
  }

  const update = (id: number, patch: Patch) => {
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

  const remove = (id: number, name: string) => {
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

  return { state, retry, items, notice, max: api.max, create, update, remove, reorder }
}

export type Collection<T extends { id: number }, Input, Patch> = ReturnType<
  typeof useCollection<T, Input, Patch>
>
