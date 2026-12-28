import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "#lib/utils"

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-4.5 py-2 text-center text-control font-semibold select-none cursor-pointer disabled:cursor-default disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4.5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        outline:
          "border-input bg-transparent text-foreground not-disabled:not-aria-disabled:hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background",
        mark: "border-mark bg-mark text-mark-foreground not-disabled:not-aria-disabled:hover:inset-ring-2 not-disabled:not-aria-disabled:hover:inset-ring-mark-foreground",
        link: "border-0 px-0 underline underline-offset-3",
        destructive:
          "border-destructive text-destructive not-disabled:not-aria-disabled:hover:bg-destructive not-disabled:not-aria-disabled:hover:text-card",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  }
)

function Button({
  className,
  variant = "outline",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
