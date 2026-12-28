import type { ReactNode } from 'react'
import { APP_NAME } from '../config'

export function StandalonePage({
  brand = true,
  aside,
  footer,
  children,
}: {
  brand?: boolean
  aside?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-md flex-col px-4 py-6 md:py-16">
      {(brand || aside) && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-6">
          {brand && (
            <p className="min-w-0 font-display text-[1.375rem] leading-none font-bold wrap-anywhere">
              {APP_NAME}
            </p>
          )}
          {aside}
        </header>
      )}
      <main className="flex min-w-0 flex-col gap-4 pb-8">{children}</main>
      {footer && <footer className="mt-auto border-t pt-4">{footer}</footer>}
    </div>
  )
}
