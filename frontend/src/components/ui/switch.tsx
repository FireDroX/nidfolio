import * as React from "react"
import { Switch as SwitchPrimitive } from "radix-ui"

import { cn } from "#lib/utils"

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border border-input bg-card px-0.5 transition-colors data-checked:border-foreground data-checked:bg-foreground",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-full bg-input transition-transform data-checked:translate-x-4.5 data-checked:bg-card"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
