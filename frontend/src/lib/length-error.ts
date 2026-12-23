import { texts } from '../texts'

export function lengthError(value: string, max: number) {
  const excess = [...value].length - max
  return excess > 0 ? texts.form.tooLong(excess) : undefined
}
