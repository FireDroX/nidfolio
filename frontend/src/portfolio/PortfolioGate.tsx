import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, Outlet, useMatch } from 'react-router'
import type { Account } from '#api/auth'
import { asApiError, type ApiError } from '#api/client'
import { getPortfolio, type Portfolio } from '#api/portfolio'
import { DashboardLayout } from '#components/DashboardLayout'
import { FullScreenState } from '#components/FullScreenState'
import { PortfolioContext } from './portfolio-context'

type State =
  | { status: 'loading' }
  | { status: 'ready'; portfolio: Portfolio | null }
  | { status: 'error'; error: ApiError }

export function PortfolioGate({ account }: { account: Account }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const onOnboarding = useMatch('/onboarding') !== null
  const missing = state.status === 'ready' && state.portfolio === null

  useEffect(() => {
    const controller = new AbortController()
    getPortfolio(controller.signal).then(
      (portfolio) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', portfolio })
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

  const setPortfolio = useCallback((portfolio: Portfolio) => {
    setState({ status: 'ready', portfolio })
  }, [])

  const reload = useCallback(async () => {
    const portfolio = await getPortfolio()
    if (portfolio) {
      setPortfolio(portfolio)
    }
    return portfolio
  }, [setPortfolio])

  useEffect(() => {
    if (!missing) {
      return
    }
    const reloadWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        reload().catch(() => undefined)
      }
    }
    document.addEventListener('visibilitychange', reloadWhenVisible)
    return () => document.removeEventListener('visibilitychange', reloadWhenVisible)
  }, [missing, reload])

  const portfolio = state.status === 'ready' ? state.portfolio : null
  const value = useMemo(
    () => ({ portfolio, setPortfolio, reload }),
    [portfolio, setPortfolio, reload],
  )

  if (state.status !== 'ready') {
    return (
      <FullScreenState
        error={state.status === 'error' ? state.error : undefined}
        onRetry={() => {
          setState({ status: 'loading' })
          setAttempt((previous) => previous + 1)
        }}
      />
    )
  }

  const redirect = missing ? !onOnboarding && '/onboarding' : onOnboarding && '/'

  return (
    <PortfolioContext value={value}>
      <DashboardLayout account={account}>
        {redirect ? <Navigate to={redirect} replace /> : <Outlet context={account} />}
      </DashboardLayout>
    </PortfolioContext>
  )
}
