import type { ComponentProps } from 'react'

export function HomeTitle(props: ComponentProps<'h2'>) {
  return (
    <h2
      tabIndex={-1}
      className="text-[1.75rem] font-bold tracking-[-0.015em] md:text-[2.125rem]"
      {...props}
    />
  )
}
