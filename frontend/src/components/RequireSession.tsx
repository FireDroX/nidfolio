import { Navigate, useLocation } from 'react-router'
import { DashboardLayout } from '#components/DashboardLayout'
import { SessionError } from '#components/SessionError'
import { useSession } from '#session/useSession'
import { texts } from '../texts'

export function RequireSession() {
  const { session, retry } = useSession()
  const { pathname, search, hash } = useLocation()

  if (session.status === 'authenticated') {
    return <DashboardLayout account={session.account} />
  }
  if (session.status === 'anonymous') {
    const to =
      session.reason === 'signedOut'
        ? '/login'
        : `/login?redirect=${encodeURIComponent(`${pathname}${search}${hash}`)}`
    return <Navigate to={to} replace />
  }
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      {session.status === 'loading' ? (
        <p role="status" className="text-muted-foreground">
          {texts.common.loading}
        </p>
      ) : (
        <SessionError error={session.error} onRetry={retry} />
      )}
    </main>
  )
}
