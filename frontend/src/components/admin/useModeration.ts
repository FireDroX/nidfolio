import { useRef, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { actionErrorText } from '#lib/action-error-text'
import { texts } from '../../texts'
import type { ReportActions } from './report-actions'

export function useModeration(actions: ReportActions) {
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string>()
  const busy = useRef(false)
  const ended = useRef(false)

  const changeOpen = (next: boolean) => {
    if (busy.current) {
      return
    }
    if (next) {
      ended.current = false
      setFailure(undefined)
    }
    setOpen(next)
  }

  const close = () => {
    ended.current = true
    setOpen(false)
  }

  const send = async <T>(
    request: () => Promise<T>,
    succeeded: (result: T) => void,
    describe: (error: ApiError) => string = actionErrorText,
  ) => {
    if (busy.current) {
      return
    }
    busy.current = true
    setSending(true)
    setFailure(undefined)
    actions.start()
    try {
      const result = await request()
      close()
      succeeded(result)
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.kind === 'notFound') {
        close()
        actions.gone(texts.admin.portfolioGone)
      } else {
        setFailure(describe(apiError))
      }
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const onCloseAutoFocus = (event: Event) => {
    if (ended.current) {
      event.preventDefault()
      actions.focusNotice()
    }
  }

  return { open, changeOpen, sending, failure, send, onCloseAutoFocus }
}
