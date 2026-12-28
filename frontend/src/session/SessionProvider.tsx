import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { getAccount, signOut as requestSignOut } from '#api/auth'
import { ApiError, onSessionLost } from '#api/client'
import { SessionContext, type SessionState } from './session-context'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading' })
  const generation = useRef(0)

  const loadAccount = useCallback(() => {
    const current = ++generation.current
    getAccount().then(
      (account) => {
        if (current === generation.current) {
          setSession({ status: 'authenticated', account })
        }
      },
      (error: unknown) => {
        if (current !== generation.current) {
          return
        }
        const apiError = error instanceof ApiError ? error : new ApiError('unexpected')
        setSession(
          apiError.kind === 'unauthorized'
            ? { status: 'anonymous', reason: 'none' }
            : { status: 'error', error: apiError },
        )
      },
    )
  }, [])

  const reload = useCallback(() => {
    setSession({ status: 'loading' })
    loadAccount()
  }, [loadAccount])

  const recheck = useCallback(() => {
    const current = ++generation.current
    getAccount().then(
      (account) => {
        if (current === generation.current) {
          setSession((previous) =>
            previous.status === 'authenticated' ? { status: 'authenticated', account } : previous,
          )
        }
      },
      () => undefined,
    )
  }, [])

  useEffect(() => {
    const unsubscribe = onSessionLost(() =>
      setSession((previous) =>
        previous.status === 'authenticated' ? { status: 'anonymous', reason: 'expired' } : previous,
      ),
    )
    const reloadFromCache = (event: PageTransitionEvent) => {
      if (event.persisted) {
        flushSync(reload)
      }
    }
    window.addEventListener('pageshow', reloadFromCache)
    loadAccount()
    return () => {
      unsubscribe()
      window.removeEventListener('pageshow', reloadFromCache)
    }
  }, [loadAccount, reload])

  const signOut = useCallback(async () => {
    await requestSignOut()
    generation.current += 1
    setSession({ status: 'anonymous', reason: 'signedOut' })
  }, [])

  const accountDeleted = useCallback(() => {
    generation.current += 1
    setSession({ status: 'anonymous', reason: 'deleted' })
  }, [])

  const value = useMemo(
    () => ({ session, retry: reload, recheck, signOut, accountDeleted }),
    [session, reload, recheck, signOut, accountDeleted],
  )

  return <SessionContext value={value}>{children}</SessionContext>
}
