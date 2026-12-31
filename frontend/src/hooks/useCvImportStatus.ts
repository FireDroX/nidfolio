import { useCallback, useEffect, useState } from 'react'
import { getCvProposal, getPreviousCvVersion } from '#api/cv-imports'

export function useCvImportStatus() {
  const [pendingUntil, setPendingUntil] = useState<string | null>(null)
  const [revertible, setRevertible] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    getCvProposal(signal).then(
      ({ proposal, expiresAt }) => {
        if (!signal.aborted) {
          setPendingUntil(proposal ? expiresAt : null)
        }
      },
      () => undefined,
    )
    getPreviousCvVersion(signal).then(
      (version) => {
        if (!signal.aborted) {
          setRevertible(version !== null)
        }
      },
      () => undefined,
    )
    return () => controller.abort()
  }, [attempt])

  const refresh = useCallback(() => setAttempt((previous) => previous + 1), [])

  return { pendingUntil, revertible, refresh }
}
