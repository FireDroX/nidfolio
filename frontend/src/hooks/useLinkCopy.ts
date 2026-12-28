import { useState } from 'react'
import { recordLinkCopy } from '#api/appearance'

export function useLinkCopy() {
  const [result, setResult] = useState<'copied' | 'copyFailed'>()

  const copy = async (url: string) => {
    setResult(undefined)
    const writing = (async () => navigator.clipboard.writeText(url))()
    recordLinkCopy().catch(() => undefined)
    try {
      await writing
      setResult('copied')
    } catch {
      setResult('copyFailed')
    }
  }

  const reset = () => setResult(undefined)

  return { result, copy, reset }
}
