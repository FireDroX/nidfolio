import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { checkUsername, type UsernameStatus } from '#api/portfolio'

const DEBOUNCE_MS = 400

export type UsernameAvailability =
  | { status: 'idle' | 'checking' | UsernameStatus }
  | { status: 'error'; error: ApiError }

export function useUsernameAvailability(username: string) {
  const [result, setResult] = useState<{ username: string; availability: UsernameAvailability }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (username === '') {
      return
    }
    const controller = new AbortController()
    const settle = (availability: UsernameAvailability) => {
      if (!controller.signal.aborted) {
        setResult({ username, availability })
      }
    }
    const timer = setTimeout(() => {
      checkUsername(username, controller.signal).then(settle, (error: unknown) =>
        settle({ status: 'error', error: asApiError(error) }),
      )
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [username, attempt])

  const retry = useCallback(() => {
    setResult(undefined)
    setAttempt((previous) => previous + 1)
  }, [])

  const markTaken = useCallback(() => {
    setResult({ username, availability: { status: 'taken' } })
  }, [username])

  const availability: UsernameAvailability =
    username === ''
      ? { status: 'idle' }
      : result?.username === username
        ? result.availability
        : { status: 'checking' }

  return { availability, retry, markTaken }
}
