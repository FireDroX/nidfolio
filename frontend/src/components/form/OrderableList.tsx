import { Plus } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ActionButton, MoveButton } from '#components/form/ListButtons'
import { focusMoveButton, swap } from '#components/form/list-moves'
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
    const message = texts.list.moved(nameOf(item, index), index + offset + 1, items.length)
    apply(swap(items, index, offset), message)
    focusMoveButton(list.current?.querySelector(`[data-item="${item.id}"]`), offset)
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

  return (
    <div className="flex flex-col gap-3">
      <ol ref={list} className="border-t empty:hidden">
        {items.map((item, index) => (
          <li key={item.id} data-item={item.id} className="flex flex-col gap-3 border-b pt-4 pb-3">
            <div data-content>{renderItem(item, index + 1)}</div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <MoveButton
                direction="up"
                name={nameOf(item, index)}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              />
              <MoveButton
                direction="down"
                name={nameOf(item, index)}
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              />
              <ActionButton
                action="remove"
                name={nameOf(item, index)}
                onClick={() => remove(index)}
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          ref={addButton}
          type="button"
          disabled={items.length >= max}
          aria-describedby={noticeId}
          onClick={add}
        >
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
        <p id={noticeId} className="text-sm text-muted-foreground">
          {maxNotice}
        </p>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
