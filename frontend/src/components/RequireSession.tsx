import { Navigate, useLocation } from 'react-router'
import { FullScreenState } from '#components/FullScreenState'
import { useSession } from '#session/useSession'
import { PortfolioGate } from '../portfolio/PortfolioGate'

export function RequireSession() {
  const { session, retry } = useSession()
  const { pathname, search, hash } = useLocation()

  if (session.status === 'authenticated') {
    return <PortfolioGate key={session.account.id} account={session.account} />
  }
  if (session.status === 'anonymous') {
    const to =
      session.reason === 'signedOut' || session.reason === 'deleted'
        ? '/login'
        : `/login?redirect=${encodeURIComponent(`${pathname}${search}${hash}`)}`
    return <Navigate to={to} replace />
  }
  return (
    <FullScreenState
      error={session.status === 'error' ? session.error : undefined}
      onRetry={retry}
    />
  )
}
