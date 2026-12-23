import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '#components/ui/alert-dialog'
import { Button } from '#components/ui/button'
import { texts } from '../texts'
import { UnsavedChangesContext } from './unsaved-changes-context'

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(new Set<string>())
  const [signingOut, setSigningOut] = useState<{ answer: (leave: boolean) => void }>()
  const focused = useRef<Element | null>(null)
  const stayed = useRef(false)
  const dirty = dirtyIds.size > 0

  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) =>
        dirty && currentLocation.pathname !== nextLocation.pathname,
      [dirty],
    ),
  )

  useEffect(() => {
    if (!dirty) {
      return
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const register = useCallback((id: string) => {
    setDirtyIds((previous) => new Set(previous).add(id))
    return () =>
      setDirtyIds((previous) => {
        const next = new Set(previous)
        next.delete(id)
        return next
      })
  }, [])

  const confirmLeave = useCallback(
    () =>
      dirty
        ? new Promise<boolean>((answer) => setSigningOut({ answer }))
        : Promise.resolve(true),
    [dirty],
  )

  const value = useMemo(() => ({ register, confirmLeave }), [register, confirmLeave])

  const answer = (leave: boolean) => {
    stayed.current = !leave
    if (blocker.state === 'blocked') {
      if (leave) {
        blocker.proceed()
      } else {
        blocker.reset()
      }
    }
    signingOut?.answer(leave)
    setSigningOut(undefined)
  }

  return (
    <UnsavedChangesContext value={value}>
      {children}
      <AlertDialog
        open={blocker.state === 'blocked' || signingOut !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            answer(false)
          }
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={() => {
            focused.current = document.activeElement
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (stayed.current && focused.current instanceof HTMLElement) {
              focused.current.focus()
            }
          }}
        >
          <AlertDialogTitle>{texts.leave.title}</AlertDialogTitle>
          <AlertDialogDescription>{texts.leave.description}</AlertDialogDescription>
          <div className="flex flex-wrap justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" className="h-10">
                {texts.leave.stay}
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="h-10"
              onClick={() => answer(true)}
            >
              {texts.leave.confirm}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </UnsavedChangesContext>
  )
}
