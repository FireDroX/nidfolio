import '@testing-library/jest-dom/vitest'
import { cleanup, configure, getConfig } from '@testing-library/react'
import { afterEach } from 'vitest'

const { asyncWrapper } = getConfig()
const { setImmediate: runImmediate } = globalThis as unknown as {
  setImmediate: (run: () => void) => void
}
const pendingEffects = () => new Promise<void>((resolve) => runImmediate(resolve))

configure({
  asyncWrapper: (callback) =>
    asyncWrapper(async () => {
      const result = await callback()
      await pendingEffects()
      return result
    }),
})

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  cleanup()
})
