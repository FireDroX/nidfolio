import { useCallback, useEffect, useState } from 'react'
import { getMilestones, type Milestones } from '#api/admin'
import { asApiError, type ApiError } from '#api/client'

export type MilestonesState =
  | { status: 'loading' }
  | { status: 'ready'; milestones: Milestones }
  | { status: 'error'; error: ApiError }

export function useMilestones() {
  const [state, setState] = useState<MilestonesState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getMilestones(controller.signal).then(
      (milestones) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', milestones })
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
