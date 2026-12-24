import { texts } from '../texts'

export function formatBytes(bytes: number, base: 1000 | 1024 = 1000) {
  const { units } = texts.account.export
  let value = bytes
  let unit = 0
  while (value >= base && unit < units.length - 1) {
    value /= base
    unit += 1
  }
  const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value)
  return `${amount} ${units[unit]}`
}
