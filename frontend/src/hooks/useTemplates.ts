import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getTemplates, type Template } from '#api/portfolio'

export type TemplatesState =
  | { status: 'loading' }
  | { status: 'ready'; templates: Template[] }
  | { status: 'error'; error: ApiError }

export function useTemplates() {
  const [state, setState] = useState<TemplatesState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getTemplates(controller.signal).then(
      (templates) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', templates })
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

  const reload = useCallback(() => setAttempt((previous) => previous + 1), [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    reload()
  }, [reload])

  return { state, reload, retry }
}
