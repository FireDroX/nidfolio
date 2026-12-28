import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '#components/ui/button'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

type ButtonProps = ComponentProps<typeof Button>

const ARROWS = { up: ArrowUp, down: ArrowDown }

const ACTIONS = { edit: texts.collection.edit, remove: texts.list.remove }

export function MoveButton({
  direction,
  name,
  ...props
}: ButtonProps & { direction: keyof typeof ARROWS; name: string }) {
  const Arrow = ARROWS[direction]
  const action = texts.list[direction]
  return (
    <Button
      type="button"
      className="size-11 border-border p-0"
      aria-label={texts.list.action(action, name)}
      title={action}
      data-action={direction}
      {...props}
    >
      <Arrow aria-hidden="true" />
    </Button>
  )
}

export function ActionButton({
  action,
  name,
  ...props
}: ButtonProps & { action: keyof typeof ACTIONS; name: string }) {
  return (
    <Button
      type="button"
      variant="link"
      className={cn('min-w-11', action === 'remove' && 'ml-auto text-destructive')}
      aria-label={texts.list.action(ACTIONS[action], name)}
      data-action={action}
      {...props}
    >
      {ACTIONS[action]}
    </Button>
  )
}
