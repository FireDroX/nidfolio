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
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { NavLink, useLocation } from 'react-router'
import type { Account } from '#api/auth'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { FeedbackDialog } from '#components/feedback/FeedbackDialog'
import { LegalLinks } from '#components/LegalLinks'
import { MENU_ENTRY } from '#components/menu-entry'
import { Button } from '#components/ui/button'
import { useSignOut } from '#hooks/useSignOut'
import { useConfirmLeave } from '#hooks/useUnsavedChanges'
import { cn } from '#lib/utils'
import { useSession } from '#session/useSession'
import { APP_NAME } from '../config'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const LINKS = [
  { to: '/', label: texts.layout.home, icon: House },
  { to: '/profile', label: texts.layout.profile, icon: CircleUserRound },
  { to: '/path', label: texts.layout.path, icon: GraduationCap },
  { to: '/skills', label: texts.layout.skills, icon: Wrench },
  { to: '/projects', label: texts.layout.projects, icon: FolderKanban },
  { to: '/appearance', label: texts.layout.appearance, icon: Palette },
]

const LINKS_WITHOUT_PORTFOLIO = [
  { to: '/onboarding', label: texts.layout.onboarding, icon: FolderPlus },
]

const ADMIN_LINK = { to: '/admin', label: texts.admin.title, icon: ShieldAlert }

const ACCOUNT_LINK = { to: '/account', label: texts.layout.account, icon: UserRound }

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
  const [menu, setMenu] = useState({ open: false, pathname })
  const menuButton = useRef<HTMLButtonElement>(null)

  if (menu.pathname !== pathname) {
    setMenu({ open: false, pathname })
  }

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

  useEffect(() => {
    if (!menu.open) {
      return
    }
    const close = () => setMenu((current) => ({ ...current, open: false }))
    const closeWhenWide = () => {
      if (menuButton.current?.offsetParent === null) {
        close()
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        close()
        menuButton.current?.focus()
      }
    }
    window.addEventListener('resize', closeWhenWide)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('resize', closeWhenWide)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menu.open])

  const signOutUnlessKept = async () => {
    if (await confirmLeave()) {
      await handleSignOut()
    }
  }

  const closeMenu = () => setMenu({ open: false, pathname })

  const closeMenuToButton = () => {
    closeMenu()
    menuButton.current?.focus()
  }

  const skipToContent = (event: MouseEvent) => {
    event.preventDefault()
    flushSync(closeMenu)
    main.current?.focus()
  }

  const menuLink = ({ to, label, icon: Icon }: (typeof LINKS)[number]) => (
    <NavLink
      key={to}
      to={to}
      end
      className={MENU_ENTRY}
      onClick={() => {
        if (menu.open && to === pathname) {
          closeMenuToButton()
        }
      }}
    >
      <Icon aria-hidden="true" />
      {label}
    </NavLink>
  )

  return (
    <div data-menu-open={menu.open || undefined} className="min-h-svh md:flex">
      <a
        href="#content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:flex focus:h-10 focus:items-center focus:rounded-md focus:border focus:bg-card focus:px-3"
      >
        {texts.layout.skipToContent}
      </a>
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-background px-4 md:hidden">
        <span className="min-w-0 truncate font-display text-xl font-bold">{APP_NAME}</span>
        <Button
          ref={menuButton}
          type="button"
          aria-expanded={menu.open}
          aria-controls="menu"
          onClick={() => setMenu({ open: !menu.open, pathname })}
        >
          {texts.layout.menu}
        </Button>
      </header>
      <div
        id="menu"
        className={cn(
          'flex-col gap-4 overflow-y-auto overscroll-contain bg-background px-3 pt-5 pb-4 md:sticky md:top-0 md:flex md:h-svh md:w-56 md:shrink-0 md:border-r',
          menu.open ? 'fixed inset-x-0 top-16 bottom-0 z-20 flex' : 'hidden',
        )}
      >
        <span className="hidden px-2.5 font-display text-[1.375rem] leading-none font-bold wrap-anywhere md:block">
          {APP_NAME}
        </span>
        <nav aria-label={texts.layout.navigation} className="flex flex-1 flex-col gap-1">
          {links.map(menuLink)}
          <div className="mt-auto flex flex-col gap-1 pt-4">
            <FeedbackDialog account={account} />
            {menuLink(ACCOUNT_LINK)}
            <button
              type="button"
              className={MENU_ENTRY}
              onClick={signOutUnlessKept}
              disabled={signingOut}
            >
              <LogOut aria-hidden="true" />
              {texts.layout.signOut}
            </button>
            {signOutError && (
              <ApiErrorMessage error={signOutError} prefix={texts.layout.signOutFailed} />
            )}
          </div>
        </nav>
        <footer>
          <p className="truncate px-2.5 text-xs text-muted-foreground">{account.email}</p>
          <LegalLinks compact />
        </footer>
      </div>
      <main
        ref={main}
        id="content"
        tabIndex={-1}
        inert={menu.open}
        className="max-w-7xl min-w-0 flex-1 px-4 pt-6 pb-10 md:px-10 md:pt-10 md:pb-16"
      >
        {children}
      </main>
    </div>
  )
}
