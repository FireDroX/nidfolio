import { useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { useSession } from '#session/useSession'

export function useSignOut() {
  const { signOut } = useSession()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<ApiError>()

  const handleSignOut = async () => {
    setSigningOut(true)
    setSignOutError(undefined)
    try {
      await signOut()
    } catch (error) {
      setSignOutError(asApiError(error))
      setSigningOut(false)
    }
  }

  return { signingOut, signOutError, handleSignOut }
}
