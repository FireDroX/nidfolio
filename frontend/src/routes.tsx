import type { RouteObject } from 'react-router'
import { RequireSession } from '#components/RequireSession'
import { AccountPage } from '#pages/AccountPage'
import { AdminPage } from '#pages/AdminPage'
import { AppearancePage } from '#pages/AppearancePage'
import { CrashPage } from '#pages/CrashPage'
import { CvImportPage } from '#pages/CvImportPage'
import { GithubImportPage } from '#pages/GithubImportPage'
import { HomePage } from '#pages/HomePage'
import { LoginPage } from '#pages/LoginPage'
import { NotFoundPage } from '#pages/NotFoundPage'
import { OnboardingPage } from '#pages/OnboardingPage'
import { PathPage } from '#pages/PathPage'
import { ProfilePage } from '#pages/ProfilePage'
import { ProjectsPage } from '#pages/ProjectsPage'
import { ReportPage } from '#pages/ReportPage'
import { SkillsPage } from '#pages/SkillsPage'

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/report', element: <ReportPage /> },
      {
        element: <RequireSession />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/cv-import', element: <CvImportPage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/path', element: <PathPage /> },
          { path: '/skills', element: <SkillsPage /> },
          { path: '/projects', element: <ProjectsPage /> },
          { path: '/projects/import', element: <GithubImportPage /> },
          { path: '/appearance', element: <AppearancePage /> },
          { path: '/admin', element: <AdminPage /> },
          { path: '/account', element: <AccountPage /> },
          { path: '/onboarding', element: <OnboardingPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
