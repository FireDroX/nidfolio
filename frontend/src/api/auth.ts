import { apiRequest, withoutRefresh } from './client'

export interface SignInMethod {
  provider: string
  login: string
}

export interface Account {
  id: number
  email: string
  role: 'user' | 'admin'
  plan: string
  signInMethods: SignInMethod[]
}

export function getAccount(signal?: AbortSignal): Promise<Account> {
  return apiRequest<Account>('/api/auth/me', { signal })
}

export function signOut(): Promise<void> {
  return withoutRefresh(() => apiRequest<void>('/api/auth/logout', { method: 'POST' }))
}

export function signInUrl(redirect: string): string {
  return `/api/auth/github?${new URLSearchParams({ redirect })}`
}
