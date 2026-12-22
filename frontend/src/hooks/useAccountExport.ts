import { useCallback, useEffect, useRef, useState } from 'react'
import { exportAccount } from '#api/account'
import { asApiError, type ApiError, type Download } from '#api/client'

export type ExportState =
  | { status: 'idle' }
  | { status: 'running'; receivedBytes: number }
  | { status: 'done' }
  | { status: 'failed'; error: ApiError }

function saveFile({ blob, filename }: Download) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function useAccountExport() {
  const [state, setState] = useState<ExportState>({ status: 'idle' })
  const running = useRef<AbortController | null>(null)

  useEffect(() => () => running.current?.abort(), [])

  const start = useCallback(async () => {
    if (running.current) {
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    running.current = controller
    setState({ status: 'running', receivedBytes: 0 })
    try {
      const download = await exportAccount({
        signal,
        onProgress: (receivedBytes) => setState({ status: 'running', receivedBytes }),
      })
      if (!signal.aborted) {
        saveFile(download)
        setState({ status: 'done' })
      }
    } catch (error) {
      if (!signal.aborted) {
        setState({ status: 'failed', error: asApiError(error) })
      }
    } finally {
      running.current = null
    }
  }, [])

  return { state, start }
}
