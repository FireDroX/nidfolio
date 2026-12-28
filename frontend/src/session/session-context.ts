import { createContext } from 'react'
import type { Account } from '#api/auth'
import type { ApiError } from '#api/client'

export type SessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; account: Account }
  | { status: 'anonymous'; reason: 'none' | 'expired' | 'signedOut' | 'deleted' }
  | { status: 'error'; error: ApiError }

export interface SessionContextValue {
  session: SessionState
  retry: () => void
  recheck: () => void
  signOut: () => Promise<void>
  accountDeleted: () => void
}

export const SessionContext = createContext<SessionContextValue | null>(null)
