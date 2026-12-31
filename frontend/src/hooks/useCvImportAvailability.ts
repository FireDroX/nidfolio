import { useEffect, useState } from 'react'
import { getCvImportAvailability } from '#api/cv-imports'

export function useCvImportAvailability() {
  const [model, setModel] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getCvImportAvailability(controller.signal).then(
      (availability) => {
        if (!controller.signal.aborted) {
          setModel(availability.available ? availability.model : null)
        }
      },
      () => undefined,
    )
    return () => controller.abort()
  }, [])

  return model
}
