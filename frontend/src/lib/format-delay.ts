export function formatDelay(seconds: number, secondWord: 'seconde' | 'second') {
  const inMinutes = seconds >= 120
  const count = inMinutes ? Math.ceil(seconds / 60) : seconds
  return `${count} ${inMinutes ? 'minute' : secondWord}${count > 1 ? 's' : ''}`
}
