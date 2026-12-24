import { useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { getAvatar } from '#api/profile'

export type AvatarState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; image: Blob }
  | { status: 'error'; error: ApiError }

export function useAvatar(initiallyPresent: boolean) {
  const [wanted, setWanted] = useState({ present: initiallyPresent })
  const [result, setResult] = useState<{ wanted: typeof wanted; state: AvatarState }>()

  useEffect(() => {
    if (!wanted.present) {
      return
    }
    const controller = new AbortController()
    const settle = (state: AvatarState) => {
      if (!controller.signal.aborted) {
        setResult({ wanted, state })
      }
    }
    getAvatar(controller.signal).then(
      (image) => settle({ status: 'ready', image }),
      (failure: unknown) => {
        const error = asApiError(failure)
        settle(error.kind === 'notFound' ? { status: 'none' } : { status: 'error', error })
      },
    )
    return () => controller.abort()
  }, [wanted])

  const state: AvatarState = !wanted.present
    ? { status: 'none' }
    : result?.wanted === wanted
      ? result.state
      : { status: 'loading' }

  return {
    state,
    reload: () => setWanted({ present: true }),
    forget: () => setWanted({ present: false }),
  }
}
