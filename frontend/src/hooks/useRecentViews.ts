import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getRecentViews, type RecentViews } from '#api/views'

export type RecentViewsState =
  | { status: 'loading' }
  | { status: 'ready'; views: RecentViews }
  | { status: 'error'; error: ApiError }

export function useRecentViews() {
  const [state, setState] = useState<RecentViewsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getRecentViews(controller.signal).then(
      (views) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', views })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  return { state, retry }
}
