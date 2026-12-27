import { useCallback } from 'react'

export function useBlobImage(blob: Blob | undefined) {
  return useCallback(
    (image: HTMLImageElement | null) => {
      if (!image || !blob) {
        return
      }
      const url = URL.createObjectURL(blob)
      image.src = encodeURI(url)
      return () => URL.revokeObjectURL(url)
    },
    [blob],
  )
}
