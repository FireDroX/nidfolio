import { Navigate, useSearchParams } from 'react-router'
import { signInUrl } from '#api/auth'
import { LegalLinks } from '#components/LegalLinks'
import { SessionError } from '#components/SessionError'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePageTitle } from '#hooks/usePageTitle'
import { safeRedirect } from '#lib/safe-redirect'
import type { SessionState } from '#session/session-context'
import { useSession } from '#session/useSession'
import { APP_NAME } from '../config'
import { texts } from '../texts'

const REDIRECT_KEY = 'signInRedirect'

function storeRedirect(redirect: string) {
  try {
    sessionStorage.setItem(REDIRECT_KEY, redirect)
  } catch {
    return
  }
}

function readStoredRedirect() {
  try {
    return sessionStorage.getItem(REDIRECT_KEY)
  } catch {
    return null
  }
}

function errorText(code: string) {
  const { errors, unknownError } = texts.login
  return Object.hasOwn(errors, code) ? errors[code as keyof typeof errors] : unknownError
}

function LoginMessage({ code, session }: { code: string | null; session: SessionState }) {
  if (code !== null) {
    return <Alert variant="destructive">{errorText(code)}</Alert>
  }
  if (session.status !== 'anonymous' || session.reason === 'none') {
    return null
  }
  return <Alert role="status">{texts.login[session.reason]}</Alert>
}

export function LoginPage() {
  const { session, retry } = useSession()
  const [params] = useSearchParams()
  const code = params.get('error')
  const redirect = safeRedirect(
    code !== null && !params.has('redirect') ? readStoredRedirect() : params.get('redirect'),
  )
  usePageTitle(texts.login.title)

  if (session.status === 'authenticated') {
    return <Navigate to={redirect} replace />
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold break-words">{APP_NAME}</h1>
      <p className="text-muted-foreground">{texts.login.intro}</p>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        {code !== 'registration_closed' && <p>{texts.login.openRegistration}</p>}
        <p>
          {texts.login.githubRequired}{' '}
          <a
            href="https://github.com/signup"
            target="_blank"
            rel="noreferrer"
            aria-label={texts.legal.newTab(texts.login.createGithubAccount)}
            className="underline underline-offset-4"
          >
            {texts.login.createGithubAccount}
          </a>
        </p>
      </div>
      <LoginMessage code={code} session={session} />
      {session.status === 'error' && <SessionError error={session.error} onRetry={retry} />}
      <Button asChild className="h-10">
        <a href={signInUrl(redirect)} onClick={() => storeRedirect(redirect)}>
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
          </svg>
          {texts.login.signIn}
        </a>
      </Button>
      <LegalLinks />
    </main>
  )
}
