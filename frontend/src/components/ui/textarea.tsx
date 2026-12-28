import * as React from "react"

import { cn } from "#lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base aria-invalid:border-destructive aria-invalid:inset-ring aria-invalid:inset-ring-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
