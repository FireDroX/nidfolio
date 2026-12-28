import { useSyncExternalStore } from 'react'

const NARROW_BELOW = 760

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

export function useViewport<T extends number | boolean>(read: () => T): T {
  return useSyncExternalStore(subscribe, read)
}

export function useNarrow() {
  return useViewport(() => window.innerWidth < NARROW_BELOW)
}
