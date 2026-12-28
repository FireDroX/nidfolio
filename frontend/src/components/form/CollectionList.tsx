import { Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { EmptyState } from '#components/EmptyState'
import { ActionButton, MoveButton } from '#components/form/ListButtons'
import { focusMoveButton, swap } from '#components/form/list-moves'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '#components/ui/alert-dialog'
import { Alert, alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import type { Collection } from '#hooks/useCollection'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

export interface ItemFormProps<T> {
  item?: T
  onSaved: (item: T) => void
  onCancel: () => void
  highlighted: boolean
}

interface CollectionListProps<T extends { id: string | number }, Input, Patch> {
  collection: Collection<T, Input, Patch>
  labels: { add: string; max: string; empty: string; example: string }
  itemName: (item: T) => string
  groupOf?: (item: T) => string
  renderSummary: (item: T) => ReactNode
  renderForm: (props: ItemFormProps<T>) => ReactNode
  afterFirst?: ReactNode
}

interface Group<T> {
  name: string
  items: T[]
}

function toGroups<T>(items: T[], groupOf: (item: T) => string): Group<T>[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const name = groupOf(item)
    groups.set(name, [...(groups.get(name) ?? []), item])
  }
  return [...groups].map(([name, members]) => ({ name, items: members }))
}

const withId = <Id,>(ids: ReadonlySet<Id>, id: Id) => new Set(ids).add(id)

const without = <Id,>(ids: ReadonlySet<Id>, id: Id) =>
  new Set([...ids].filter((other) => other !== id))

export function CollectionList<T extends { id: string | number }, Input, Patch>({
  collection,
  labels,
  itemName,
  groupOf,
  renderSummary,
  renderForm,
  afterFirst,
}: CollectionListProps<T, Input, Patch>) {
  const { state, retry, items, notice, max } = collection
  const [editing, setEditing] = useState<ReadonlySet<T['id']>>(new Set<T['id']>())
  const [creating, setCreating] = useState(false)
  const [target, setTarget] = useState<T>()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState<ReadonlySet<T['id']>>(new Set<T['id']>())
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 })
  const [startedList, setStartedList] = useState(false)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const rendered = useRef(items)
  const dialogItem = useRef<T['id']>(undefined)
  const afterDialog = useRef<() => void>(undefined)
  const id = useId()

  const groups = groupOf ? toGroups(items, groupOf) : [{ name: '', items }]
  const ordered = groups.flatMap((group) => group.items)
  const full = max !== null && items.length >= max
  const lastEditor = [...editing].filter((id) => items.some((item) => item.id === id)).at(-1)

  useEffect(() => {
    const editorVanished = rendered.current.some(
      (before) => editing.has(before.id) && !items.some((item) => item.id === before.id),
    )
    rendered.current = items
    if (editorVanished && document.activeElement === document.body) {
      root?.querySelector<HTMLElement>('[data-add]')?.focus()
    }
  }, [items, editing, root])

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-muted-foreground">
        {texts.common.loading}
      </p>
    )
  }
  if (state.status === 'error') {
    return (
      <>
        <ApiErrorMessage error={state.error} />
        <Button variant="outline" className="self-start" onClick={retry}>
          {texts.common.retry}
        </Button>
      </>
    )
  }

  const find = (selector: string) => root?.querySelector<HTMLElement>(selector)
  const focusAddButton = () => find('[data-add]')?.focus()
  const itemPart = (itemId: T['id'], part: string) => find(`[data-item="${itemId}"] > ${part}`)
  const focusAction = (itemId: T['id'], action: 'edit' | 'remove') =>
    itemPart(itemId, `[data-actions] > [data-action="${action}"]`)?.focus()
  const focusFirstField = (container: Element | null | undefined) =>
    container?.querySelector<HTMLElement>('input, select, textarea')?.focus()

  const show = (message: string) =>
    setAnnouncement(({ count }) => ({ message, count: count + 1 }))
  const announce = (message: string) => flushSync(() => show(message))

  const reorder = (next: Group<T>[]) =>
    collection.reorder(
      next.flatMap((group) => group.items),
      () => show(''),
    )

  const move = (group: Group<T>, index: number, offset: -1 | 1) => {
    if (!group.items[index + offset]) {
      return
    }
    const item = group.items[index]
    reorder(
      groups.map((other) =>
        other === group ? { ...group, items: swap(group.items, index, offset) } : other,
      ),
    )
    announce(texts.list.moved(itemName(item), index + offset + 1, group.items.length))
    focusMoveButton(itemPart(item.id, '[data-actions]'), offset)
  }

  const moveGroup = (index: number, offset: -1 | 1) => {
    if (!groups[index + offset]) {
      return
    }
    reorder(swap(groups, index, offset))
    announce(
      texts.collection.groupMoved(groups[index].name, index + offset + 1, groups.length),
    )
    focusMoveButton(find(`[data-group="${index + offset}"] > div > [data-actions]`), offset)
  }

  const edit = (item: T) => {
    flushSync(() => setEditing((previous) => withId(previous, item.id)))
    focusFirstField(itemPart(item.id, '[data-editor]'))
  }

  const cancelEdit = (item: T) => {
    flushSync(() => setEditing((previous) => without(previous, item.id)))
    focusAction(item.id, 'edit')
  }

  const saved = (item: T) => {
    flushSync(() => {
      setEditing((previous) => without(previous, item.id))
      show(texts.collection.saved(itemName(item)))
    })
    focusAction(item.id, 'edit')
  }

  const add = () => {
    if (!creating && full) {
      return
    }
    flushSync(() => setCreating(true))
    focusFirstField(find('[data-new]'))
  }

  const cancelCreation = () => {
    flushSync(() => setCreating(false))
    focusAddButton()
  }

  const created = (item: T) => {
    flushSync(() => {
      setCreating(false)
      show(texts.collection.added(itemName(item)))
      if (items.length === 0) {
        setStartedList(true)
      }
    })
    focusAction(item.id, 'edit')
  }

  const askDeletion = (item: T) => {
    dialogItem.current = item.id
    afterDialog.current = () => focusAction(item.id, 'remove')
    setTarget(item)
    setConfirming(true)
  }

  const closeDialog = () => {
    dialogItem.current = undefined
    setConfirming(false)
  }

  const remove = async (item: T) => {
    if (deleting.has(item.id)) {
      return
    }
    const index = ordered.findIndex((other) => other.id === item.id)
    const neighbours = [...ordered.slice(index + 1), ...ordered.slice(0, index).reverse()]
    setDeleting((previous) => withId(previous, item.id))
    const result = await collection.remove(item.id, itemName(item))
    setDeleting((previous) => without(previous, item.id))
    const open = dialogItem.current === item.id
    if (result === 'failed') {
      if (open) {
        closeDialog()
      }
      return
    }
    const settle = () => {
      const neighbour = neighbours.find((other) => find(`[data-item="${other.id}"]`))
      if (neighbour) {
        focusAction(neighbour.id, 'remove')
      } else {
        focusAddButton()
      }
    }
    const report = () => {
      if (result === 'removed') {
        const remaining = root?.querySelectorAll('[data-item]').length ?? 0
        announce(texts.list.removed(itemName(item), remaining))
      }
    }
    if (open) {
      afterDialog.current = () => {
        settle()
        report()
      }
      closeDialog()
    } else {
      if (document.activeElement === document.body) {
        settle()
      }
      report()
    }
  }

  const renderList = (group: Group<T>, labelledBy?: string) => (
    <ol aria-labelledby={labelledBy} className="border-t">
      {group.items.map((item, index) => {
        const name = itemName(item)
        return (
          <li
            key={item.id}
            data-item={item.id}
            className={cn(
              'min-w-0 border-b',
              groupOf
                ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5'
                : 'pt-4 pb-3',
            )}
          >
            <div className={cn('min-w-0 wrap-anywhere', groupOf && 'max-md:w-full')}>
              {renderSummary(item)}
            </div>
            <div
              data-actions
              className={cn(
                'flex flex-wrap items-center gap-x-2 gap-y-1',
                groupOf ? 'max-md:w-full md:ml-auto' : 'mt-1.5',
              )}
            >
              <ActionButton
                action="edit"
                name={name}
                aria-expanded={editing.has(item.id)}
                onClick={() => edit(item)}
              />
              <MoveButton
                direction="up"
                name={name}
                aria-disabled={index === 0}
                onClick={() => move(group, index, -1)}
              />
              <MoveButton
                direction="down"
                name={name}
                aria-disabled={index === group.items.length - 1}
                onClick={() => move(group, index, 1)}
              />
              <ActionButton action="remove" name={name} onClick={() => askDeletion(item)} />
            </div>
            {editing.has(item.id) && (
              <div data-editor className={groupOf ? 'w-full' : 'mt-1.5'}>
                {renderForm({
                  item,
                  onSaved: saved,
                  onCancel: () => cancelEdit(item),
                  highlighted: !creating && item.id === lastEditor,
                })}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )

  return (
    <div ref={setRoot} className="flex flex-col gap-4">
      {notice?.role === 'alert' && (
        <Alert variant="destructive" className="sticky top-18 z-10 md:top-2">
          {notice.message}
        </Alert>
      )}
      <p
        role="status"
        className={cn(alertVariants(), 'sticky top-18 z-10 empty:sr-only md:top-2')}
      >
        {notice?.role === 'status' && notice.message}
      </p>
      {items.length === 0 && (
        <EmptyState>
          <p>{labels.empty}</p>
          <p className="mt-1.5 text-sm text-muted-foreground">{labels.example}</p>
        </EmptyState>
      )}
      {items.length > 0 &&
        (groupOf ? (
          <div className="flex flex-col gap-7">
            {groups.map((group, index) => {
              const headingId = `${id}-group-${index}`
              const name = texts.collection.group(group.name)
              return (
                <section key={group.name} data-group={index} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <h2 id={headingId} className="min-w-0 wrap-anywhere">
                      {group.name}
                    </h2>
                    <div data-actions className="flex shrink-0 gap-2">
                      <MoveButton
                        direction="up"
                        name={name}
                        aria-disabled={index === 0}
                        onClick={() => moveGroup(index, -1)}
                      />
                      <MoveButton
                        direction="down"
                        name={name}
                        aria-disabled={index === groups.length - 1}
                        onClick={() => moveGroup(index, 1)}
                      />
                    </div>
                  </div>
                  {renderList(group, headingId)}
                </section>
              )
            })}
          </div>
        ) : (
          renderList(groups[0])
        ))}
      {creating && (
        <div data-new>
          {renderForm({ onSaved: created, onCancel: cancelCreation, highlighted: true })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          data-add
          type="button"
          variant={items.length === 0 && !creating ? 'mark' : 'outline'}
          aria-disabled={full && !creating}
          aria-describedby={`${id}-max`}
          onClick={add}
        >
          <Plus aria-hidden="true" />
          {labels.add}
        </Button>
        <p id={`${id}-max`} className="text-sm text-muted-foreground">
          {labels.max}
        </p>
      </div>
      {startedList && items.length > 0 && afterFirst}
      <p
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-5 z-30 flex justify-center"
      >
        {announcement.message && (
          <span
            key={announcement.count}
            className="animate-out rounded-md bg-foreground px-4 py-2.5 text-sm wrap-anywhere text-background delay-4000 fade-out fill-mode-forwards"
          >
            {announcement.message}
          </span>
        )}
      </p>
      <AlertDialog open={confirming} onOpenChange={(open) => !open && closeDialog()}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            afterDialog.current?.()
          }}
        >
          {target && (
            <>
              <AlertDialogTitle className="wrap-anywhere">
                {texts.collection.deleteTitle(itemName(target))}
              </AlertDialogTitle>
              <AlertDialogDescription>{texts.collection.deleteWarning}</AlertDialogDescription>
              <p role="status" className="text-sm text-muted-foreground empty:sr-only">
                {deleting.has(target.id) && texts.collection.deleting}
              </p>
              <div className="flex flex-wrap justify-between gap-3">
                <AlertDialogCancel asChild>
                  <Button type="button" variant="outline">
                    {texts.collection.cancel}
                  </Button>
                </AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  aria-disabled={deleting.has(target.id)}
                  onClick={() => remove(target)}
                >
                  {texts.list.remove}
                </Button>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
