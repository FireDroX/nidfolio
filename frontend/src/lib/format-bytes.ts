import { texts } from '../texts'

export function formatBytes(bytes: number) {
  const { units } = texts.account.export
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit += 1
  }
  const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value)
  return `${amount} ${units[unit]}`
}
