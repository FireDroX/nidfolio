import * as React from "react"

import { cn } from "#lib/utils"

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base aria-invalid:border-destructive aria-invalid:inset-ring aria-invalid:inset-ring-destructive",
        className
      )}
      {...props}
    />
  )
}

export { NativeSelect }
