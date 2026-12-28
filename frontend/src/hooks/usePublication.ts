import { useRef, useState } from 'react'
import { publish, unpublish } from '#api/appearance'
import { asApiError, type ApiError } from '#api/client'
import type { Portfolio } from '#api/portfolio'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

type Action = 'publishing' | 'unpublishing'
export type MissingField = keyof typeof texts.appearance.publication.missingFields

const isMissingField = (field: string): field is MissingField =>
  Object.hasOwn(texts.appearance.publication.missingFields, field)

export function usePublication() {
  const { setPortfolio, reload } = usePortfolio()
  const [action, setAction] = useState<Action>()
  const [failure, setFailure] = useState<ApiError>()
  const [missing, setMissing] = useState<MissingField[]>([])
  const sending = useRef(false)

  const run = async (next: Action, request: () => Promise<Portfolio>) => {
    if (sending.current) {
      return false
    }
    sending.current = true
    setAction(next)
    setFailure(undefined)
    setMissing([])
    try {
      setPortfolio(await request())
      return true
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.kind === 'forbidden') {
        const current = await reload().catch(() => null)
        if (current?.status === 'suspended') {
          return true
        }
      }
      const fields = apiError.missing?.filter(isMissingField) ?? []
      if (apiError.status === 409 && fields.length > 0) {
        setMissing(fields)
      } else {
        setFailure(apiError)
      }
      return false
    } finally {
      sending.current = false
      setAction(undefined)
    }
  }

  return {
    action,
    failure,
    missing,
    publish: () => run('publishing', publish),
    unpublish: () => run('unpublishing', unpublish),
  }
}
