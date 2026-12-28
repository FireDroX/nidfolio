import { useContext, useEffect, useId } from 'react'
import { UnsavedChangesContext } from '#components/unsaved-changes-context'

function useUnsavedChangesContext() {
  const context = useContext(UnsavedChangesContext)
  if (!context) {
    throw new Error('Unsaved changes must be used inside UnsavedChangesProvider')
  }
  return context
}

export function useUnsavedChanges(dirty: boolean) {
  const { register } = useUnsavedChangesContext()
  const id = useId()

  useEffect(() => (dirty ? register(id) : undefined), [dirty, id, register])
}

export function useConfirmLeave() {
  return useUnsavedChangesContext().confirmLeave
}
