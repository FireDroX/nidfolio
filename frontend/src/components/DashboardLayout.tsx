import {
  CircleUserRound,
  FolderKanban,
  FolderPlus,
  GraduationCap,
  House,
  LogOut,
  Palette,
  ShieldAlert,
  UserRound,
  Wrench,
} from 'lucide-react'
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { Account } from '#api/auth'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { FeedbackDialog } from '#components/feedback/FeedbackDialog'
import { LegalLinks } from '#components/LegalLinks'
import { Button } from '#components/ui/button'
import { useSignOut } from '#hooks/useSignOut'
import { useConfirmLeave } from '#hooks/useUnsavedChanges'
import { cn } from '#lib/utils'
import { useSession } from '#session/useSession'
import { APP_NAME } from '../config'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const ACCOUNT_LINK = { to: '/account', label: texts.layout.account, icon: UserRound }

const LINKS = [
  { to: '/', label: texts.layout.home, icon: House },
  { to: '/profile', label: texts.layout.profile, icon: CircleUserRound },
  { to: '/path', label: texts.layout.path, icon: GraduationCap },
  { to: '/skills', label: texts.layout.skills, icon: Wrench },
  { to: '/projects', label: texts.layout.projects, icon: FolderKanban },
  { to: '/appearance', label: texts.layout.appearance, icon: Palette },
  ACCOUNT_LINK,
]

const LINKS_WITHOUT_PORTFOLIO = [
  { to: '/onboarding', label: texts.layout.onboarding, icon: FolderPlus },
  ACCOUNT_LINK,
]

const ADMIN_LINK = { to: '/admin', label: texts.admin.title, icon: ShieldAlert }

export function DashboardLayout({ account, children }: { account: Account; children: ReactNode }) {
  const { recheck } = useSession()
  const { signingOut, signOutError, handleSignOut } = useSignOut()
  const { portfolio } = usePortfolio()
  const confirmLeave = useConfirmLeave()
  const { pathname } = useLocation()
  const previousPathname = useRef(pathname)
  const main = useRef<HTMLElement>(null)
  const ownLinks = portfolio ? LINKS : LINKS_WITHOUT_PORTFOLIO
  const links = account.role === 'admin' ? [...ownLinks, ADMIN_LINK] : ownLinks

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname
      main.current?.focus()
      recheck()
    }
  }, [pathname, recheck])

  useEffect(() => {
    const recheckWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        recheck()
      }
    }
    document.addEventListener('visibilitychange', recheckWhenVisible)
    return () => document.removeEventListener('visibilitychange', recheckWhenVisible)
  }, [recheck])

  const signOutUnlessKept = async () => {
    if (await confirmLeave()) {
      await handleSignOut()
    }
  }

  const skipToContent = (event: MouseEvent) => {
    event.preventDefault()
    main.current?.focus()
  }

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:flex focus:h-10 focus:items-center focus:rounded-lg focus:border focus:bg-background focus:px-3"
      >
        {texts.layout.skipToContent}
      </a>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-2">
        <span className="max-w-2/5 shrink-0 truncate font-semibold">{APP_NAME}</span>
        <div className="flex min-w-0 items-center gap-3">
          <span className="min-w-0 truncate text-sm text-muted-foreground">{account.email}</span>
          <Button variant="outline" className="h-10" onClick={signOutUnlessKept} disabled={signingOut}>
            <LogOut aria-hidden="true" />
            {texts.layout.signOut}
          </Button>
        </div>
      </header>
      {signOutError && (
        <div className="px-4 pt-4">
          <ApiErrorMessage error={signOutError} prefix={texts.layout.signOutFailed} />
        </div>
      )}
      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label={texts.layout.navigation}
          className="flex flex-wrap gap-1 border-b p-2 md:w-56 md:flex-col md:flex-nowrap md:border-r md:border-b-0"
        >
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                cn(
                  'flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted hover:text-foreground',
                  isActive ? 'bg-muted text-foreground' : 'text-muted-foreground',
                )
              }
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </NavLink>
          ))}
          <FeedbackDialog account={account} />
        </nav>
        <main ref={main} id="content" tabIndex={-1} className="min-w-0 flex-1 p-4 md:p-8">
          {children}
        </main>
      </div>
      <footer className="border-t px-4 py-1">
        <LegalLinks />
      </footer>
    </div>
  )
}
