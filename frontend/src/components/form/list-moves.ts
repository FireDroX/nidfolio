export function swap<T>(items: T[], index: number, offset: -1 | 1) {
  const next = [...items]
  next[index] = items[index + offset]
  next[index + offset] = items[index]
  return next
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
