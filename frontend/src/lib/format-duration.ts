const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function inUnit(count: number, unit: 'minute' | 'hour' | 'day') {
  return new Intl.NumberFormat('fr-FR', { style: 'unit', unit, unitDisplay: 'long' }).format(count)
}

export function formatDuration(seconds: number) {
  if (seconds < MINUTE) {
    return 'moins d’une minute'
  }
  const minutes = Math.round(seconds / MINUTE)
  if (minutes < 60) {
    return inUnit(minutes, 'minute')
  }
  const hours = Math.round(seconds / HOUR)
  return hours < 48 ? inUnit(hours, 'hour') : inUnit(Math.round(seconds / DAY), 'day')
}
