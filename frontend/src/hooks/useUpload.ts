import { useEffect, useRef, useState } from 'react'
import { ApiError, isAbortError } from '#api/client'
import type { BundleHandlers } from '#api/projects'
import { useUnsavedChanges } from '#hooks/useUnsavedChanges'

export type UploadState =
  | { phase: 'idle' }
  | { phase: 'sending'; sent: number; total: number }
  | { phase: 'checking' }
  | { phase: 'cancelling' }

export class UploadCancelledError extends ApiError {
  constructor() {
    super('unexpected')
  }
}

export function useUpload() {
  const [state, setState] = useState<UploadState>({ phase: 'idle' })
  const running = useRef<AbortController | null>(null)
  const busy = state.phase !== 'idle'
  useUnsavedChanges(busy)

  useEffect(() => () => running.current?.abort(), [])

  const run = async <T>(task: (handlers: Required<BundleHandlers>) => Promise<T>) => {
    if (running.current) {
      return undefined
    }
    const controller = new AbortController()
    const { signal } = controller
    running.current = controller
    const show = (next: UploadState) => {
      if (!signal.aborted) {
        setState(next)
      }
    }
    show({ phase: 'sending', sent: 0, total: 0 })
    try {
      return await task({
        signal,
        onProgress: (sent, total) => show({ phase: 'sending', sent, total }),
        onSent: () => show({ phase: 'checking' }),
      })
    } catch (error) {
      throw isAbortError(error) ? new UploadCancelledError() : error
    } finally {
      running.current = null
      setState({ phase: 'idle' })
    }
  }

  const cancel = () => {
    if (running.current && !running.current.signal.aborted) {
      setState({ phase: 'cancelling' })
      running.current.abort()
    }
  }

  return { state, busy, run, cancel }
}
