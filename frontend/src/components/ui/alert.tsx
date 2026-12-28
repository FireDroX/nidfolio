import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "#lib/utils"

const alertVariants = cva(
  "w-full border-l-4 bg-card px-3.5 py-3 text-left text-sm wrap-anywhere",
  {
    variants: {
      variant: {
        default: "border-l-foreground text-card-foreground",
        destructive: "border-l-destructive text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Alert, alertVariants }
