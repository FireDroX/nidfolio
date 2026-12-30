import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'

export type AdminTotalsState<Data> =
  | { status: 'loading' }
  | { status: 'ready'; data: Data }
  | { status: 'error'; error: ApiError }

export function useAdminTotals<Data>(load: (signal: AbortSignal) => Promise<Data>) {
  const [state, setState] = useState<AdminTotalsState<Data>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', data })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  return { state, retry }
}
