import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getProfile, type Profile } from '#api/profile'

export type ProfileState =
  | { status: 'loading' }
  | { status: 'ready'; profile: Profile }
  | { status: 'error'; error: ApiError }

export function useProfile() {
  const [state, setState] = useState<ProfileState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getProfile(controller.signal).then(
      (profile) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', profile })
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
