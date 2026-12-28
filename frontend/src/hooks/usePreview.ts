import { useCallback, useEffect, useRef, useState } from 'react'
import { createPreview, type AppearanceSettings } from '#api/appearance'
import { asApiError, type ApiError } from '#api/client'
import { normalizeConfig } from '#lib/appearance-config'

export const PREVIEW_DEBOUNCE_MS = 600

export type PreviewStatus = 'loading' | 'ready' | 'expired' | 'error'

interface Settled {
  key: string
  attempt: number
  error?: ApiError
}

interface Frame {
  url: string
  deadline?: number
}

interface PreviewOptions {
  enabled: boolean
  valid: boolean
  onNotFound: () => Promise<unknown>
}

export function usePreview(
  { template, config }: AppearanceSettings,
  { enabled, valid, onNotFound }: PreviewOptions,
) {
  const key = JSON.stringify({ template, config: normalizeConfig(config) })
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled>()
  const [frame, setFrame] = useState<Frame>()
  const [expiredUrl, setExpiredUrl] = useState<string>()
  const sentAttempt = useRef<number>(undefined)
  const stale = settled?.key !== key || settled.attempt !== attempt

  useEffect(() => {
    if (!enabled || !valid || !stale) {
      return
    }
    const controller = new AbortController()
    const send = async () => {
      sentAttempt.current = attempt
      try {
        const { url, expiresAt } = await createPreview(JSON.parse(key), controller.signal)
        if (!controller.signal.aborted) {
          const deadline = Date.parse(expiresAt)
          setFrame({ url, deadline: deadline > Date.now() ? deadline : undefined })
          setSettled({ key, attempt })
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          const error = asApiError(failure)
          setSettled({ key, attempt, error })
          if (error.kind === 'notFound') {
            onNotFound().catch(() => undefined)
          }
        }
      }
    }
    const timer = setTimeout(send, sentAttempt.current === attempt ? PREVIEW_DEBOUNCE_MS : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, valid, stale, key, attempt, onNotFound])

  useEffect(() => {
    if (frame?.deadline === undefined) {
      return
    }
    const { url, deadline } = frame
    const expire = () => setExpiredUrl(url)
    const expireIfDue = () => {
      if (Date.now() >= deadline) {
        expire()
      }
    }
    const timer = setTimeout(expire, deadline - Date.now())
    document.addEventListener('visibilitychange', expireIfDue)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', expireIfDue)
    }
  }, [frame])

  const reload = useCallback(() => setAttempt((previous) => previous + 1), [])

  let status: PreviewStatus = 'ready'
  if (enabled && valid && stale) {
    status = 'loading'
  } else if (settled?.error) {
    status = 'error'
  } else if (frame && frame.url === expiredUrl) {
    status = 'expired'
  }

  return { status, url: frame?.url, error: settled?.error, reload }
}
