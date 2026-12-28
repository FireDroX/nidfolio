import type { ComponentProps } from 'react'
import { RouterProvider } from 'react-router/dom'
import { SessionProvider } from '#session/SessionProvider'

export function App({ router }: { router: ComponentProps<typeof RouterProvider>['router'] }) {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  )
}
