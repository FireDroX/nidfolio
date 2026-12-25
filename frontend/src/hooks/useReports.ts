import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AdminRoleLostError,
  getReports,
  type Report,
  type ReportPage,
  type ReportStatus,
} from '#api/admin'
import { asApiError, type ApiError } from '#api/client'

interface Result {
  view: string
  data?: ReportPage
  error?: ApiError
}

export function useReports(status: ReportStatus | undefined, page: number) {
  const view = `${status ?? 'all'}:${page}`
  const [result, setResult] = useState<Result>()
  const [withdrawn, setWithdrawn] = useState(false)
  const wanted = useRef({ view, status, page })
  const request = useRef<AbortController>(undefined)

  const reload = useCallback(async (): Promise<ApiError | undefined> => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { view, status, page } = wanted.current
    try {
      const data = await getReports({ status, page }, controller.signal)
      if (!controller.signal.aborted) {
        setResult({ view, data })
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }
      const failure = asApiError(error)
      if (failure instanceof AdminRoleLostError) {
        setWithdrawn(true)
      }
      setResult((previous) =>
        previous?.view === view && previous.data ? previous : { view, error: failure },
      )
      return failure
    }
  }, [])

  useEffect(() => {
    wanted.current = { view, status, page }
    void reload()
    return () => request.current?.abort()
  }, [view, status, page, reload])

  const retry = () => {
    setResult(undefined)
    void reload()
  }

  const patch = useCallback((update: (report: Report) => Report) => {
    setResult((previous) =>
      previous?.data
        ? { ...previous, data: { ...previous.data, items: previous.data.items.map(update) } }
        : previous,
    )
  }, [])

  const current = result?.view === view ? result : undefined

  return { data: current?.data, error: current?.error, withdrawn, reload, retry, patch }
}
