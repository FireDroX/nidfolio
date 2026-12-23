import type { RouteObject } from 'react-router'
import { RequireSession } from '#components/RequireSession'
import { AccountPage } from '#pages/AccountPage'
import { CrashPage } from '#pages/CrashPage'
import { HomePage } from '#pages/HomePage'
import { LoginPage } from '#pages/LoginPage'
import { NotFoundPage } from '#pages/NotFoundPage'
import { OnboardingPage } from '#pages/OnboardingPage'
import { ProfilePage } from '#pages/ProfilePage'

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireSession />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/account', element: <AccountPage /> },
          { path: '/onboarding', element: <OnboardingPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
