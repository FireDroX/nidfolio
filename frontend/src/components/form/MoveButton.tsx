import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '#components/ui/button'
import { texts } from '../../texts'

const MOVES = {
  up: { label: texts.list.up, Icon: ArrowUp },
  down: { label: texts.list.down, Icon: ArrowDown },
}

interface MoveButtonProps extends ComponentProps<typeof Button> {
  direction: keyof typeof MOVES
  name: string
}

export function MoveButton({ direction, name, ...props }: MoveButtonProps) {
  const { label, Icon } = MOVES[direction]

  return (
    <Button
      type="button"
      variant="outline"
      className="size-11 border-border px-0"
      data-action={direction}
      aria-label={texts.list.action(label, name)}
      title={label}
      {...props}
    >
      <Icon aria-hidden />
    </Button>
  )
}
