import { lengthError } from '#lib/length-error'

interface LineListRules {
  max: number
  maxLength: number
  tooMany: (max: number, count: number) => string
  tooLong: (line: string, maxLength: number) => string
}

export const parseLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

export function linesError(text: string, { max, maxLength, tooMany, tooLong }: LineListRules) {
  const lines = parseLines(text)
  if (lines.length > max) {
    return tooMany(max, lines.length)
  }
  const long = lines.find((line) => lengthError(line, maxLength))
  return long && tooLong(long, maxLength)
}
