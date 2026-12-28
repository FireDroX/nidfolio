import { useCallback, useEffect, useState } from 'react'
import { getReportChallenge } from '#api/reports'
import { loadTurnstile, type Turnstile } from '#lib/turnstile'

export function useReportChallenge(language: string) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [siteKey, setSiteKey] = useState<string>()
  const [token, setToken] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [widget, setWidget] = useState<{ turnstile: Turnstile; id: string }>()

  useEffect(() => {
    if (siteKey !== undefined) {
      return
    }
    const controller = new AbortController()
    getReportChallenge(controller.signal).then(
      (challenge) => setSiteKey(challenge.siteKey),
      () => {
        if (!controller.signal.aborted) {
          setFailed(true)
        }
      },
    )
    return () => controller.abort()
  }, [siteKey, attempt])

  useEffect(() => {
    if (siteKey === undefined || !container) {
      return
    }
    let cancelled = false
    let remove: (() => void) | undefined
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) {
          return
        }
        const id = turnstile.render(container, {
          sitekey: siteKey,
          size: 'flexible',
          theme: 'auto',
          language,
          callback: (value) => {
            setFailed(false)
            setToken(value)
          },
          'expired-callback': () => setToken(undefined),
          'timeout-callback': () => setToken(undefined),
          'error-callback': () => {
            setToken(undefined)
            setFailed(true)
            return true
          },
        })
        remove = () => turnstile.remove(id)
        setWidget({ turnstile, id })
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
      remove?.()
      setWidget(undefined)
      setToken(undefined)
      setFailed(false)
    }
  }, [siteKey, language, container, attempt])

  const reset = useCallback(() => {
    setToken(undefined)
    widget?.turnstile.reset(widget.id)
  }, [widget])

  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((previous) => previous + 1)
  }, [])

  const ready = widget !== undefined

  return { containerRef: setContainer, token, ready, failed, reset, retry }
}
