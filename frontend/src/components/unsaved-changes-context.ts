import { createContext } from 'react'

export interface UnsavedChangesContextValue {
  register: (id: string) => () => void
  confirmLeave: () => Promise<boolean>
}

export const UnsavedChangesContext = createContext<UnsavedChangesContextValue | null>(null)
