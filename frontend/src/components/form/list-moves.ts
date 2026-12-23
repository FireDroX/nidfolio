import { texts } from '../../texts'

export function swap<T>(items: T[], index: number, offset: -1 | 1) {
  const next = [...items]
  next[index] = items[index + offset]
  next[index + offset] = items[index]
  return next
}

export function listAction(label: string, name: string) {
  return {
    type: 'button' as const,
    variant: 'outline' as const,
    className: 'h-10 aria-disabled:opacity-50',
    'aria-label': texts.list.action(label, name),
    children: label,
  }
}

export function focusMoveButton(scope: Element | null | undefined, offset: -1 | 1) {
  const [same, opposite] = offset < 0 ? ['up', 'down'] : ['down', 'up']
  const button = scope?.querySelector<HTMLButtonElement>(`[data-action="${same}"]`)
  const blocked = button?.disabled || button?.getAttribute('aria-disabled') === 'true'
  const target = blocked
    ? scope?.querySelector<HTMLButtonElement>(`[data-action="${opposite}"]`)
    : button
  target?.focus()
}
