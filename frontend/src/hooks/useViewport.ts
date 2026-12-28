import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

export function useViewport<T extends number | boolean>(read: () => T): T {
  return useSyncExternalStore(subscribe, read)
}
