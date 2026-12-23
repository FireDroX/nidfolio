import { useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '#components/ui/button'
import { texts } from '../../texts'

interface OrderableListProps<T> {
  items: T[]
  max: number
  addLabel: string
  maxNotice: string
  itemName: (item: T) => string
  fallbackName: (position: number) => string
  createItem: () => T
  renderItem: (item: T, position: number) => ReactNode
  onChange: (items: T[]) => void
}

export function OrderableList<T extends { id: string }>({
  items,
  max,
  addLabel,
  maxNotice,
  itemName,
  fallbackName,
  createItem,
  renderItem,
  onChange,
}: OrderableListProps<T>) {
  const [announcement, setAnnouncement] = useState('')
  const list = useRef<HTMLOListElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const noticeId = useId()

  const nameOf = (item: T, index: number) => itemName(item).trim() || fallbackName(index + 1)

  const find = <E extends HTMLElement>(item: T, selector: string) =>
    list.current?.querySelector<E>(`[data-item="${item.id}"] ${selector}`)

  const apply = (next: T[], message: string) =>
    flushSync(() => {
      onChange(next)
      setAnnouncement(message)
    })

  const move = (index: number, offset: -1 | 1) => {
    const item = items[index]
    const next = [...items]
    next[index] = items[index + offset]
    next[index + offset] = item
    apply(next, texts.list.moved(nameOf(item, index), index + offset + 1, items.length))
    const [same, opposite] = offset < 0 ? ['up', 'down'] : ['down', 'up']
    const button = find<HTMLButtonElement>(item, `[data-action="${same}"]`)
    const target = button?.disabled ? find(item, `[data-action="${opposite}"]`) : button
    target?.focus()
  }

  const remove = (index: number) => {
    const next = items.filter((_, position) => position !== index)
    apply(next, texts.list.removed(nameOf(items[index], index), next.length))
    const neighbour = next[index] ?? next[index - 1]
    const target = neighbour ? find(neighbour, '[data-action="remove"]') : addButton.current
    target?.focus()
  }

  const add = () => {
    const item = createItem()
    apply([...items, item], '')
    find(item, '[data-content]')?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }

  const action = (label: string, item: T, index: number) => ({
    type: 'button' as const,
    variant: 'outline' as const,
    className: 'h-10',
    'aria-label': texts.list.action(label, nameOf(item, index)),
    children: label,
  })

  return (
    <div className="flex flex-col gap-3">
      <ol ref={list} className="flex flex-col gap-3">
        {items.map((item, index) => (
          <li key={item.id} data-item={item.id} className="flex flex-col gap-3 rounded-lg border p-3">
            <div data-content>{renderItem(item, index + 1)}</div>
            <div className="flex flex-wrap gap-2">
              <Button
                {...action(texts.list.up, item, index)}
                data-action="up"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              />
              <Button
                {...action(texts.list.down, item, index)}
                data-action="down"
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              />
              <Button
                {...action(texts.list.remove, item, index)}
                data-action="remove"
                onClick={() => remove(index)}
              />
            </div>
          </li>
        ))}
      </ol>
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="h-10 self-start"
        disabled={items.length >= max}
        aria-describedby={noticeId}
        onClick={add}
      >
        {addLabel}
      </Button>
      <p id={noticeId} className="text-sm text-muted-foreground">
        {maxNotice}
      </p>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
