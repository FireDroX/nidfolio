import { describe, expect, it } from 'vitest'
import { formatDuration } from './format-duration'

describe('formatDuration', () => {
  it.each([
    [0, 'moins d’une minute'],
    [59, 'moins d’une minute'],
    [60, '1 minute'],
    [150, '3 minutes'],
    [3569, '59 minutes'],
    [3570, '1\u00a0heure'],
    [3600, '1\u00a0heure'],
    [47 * 3600, '47\u00a0heures'],
    [47.5 * 3600, '2\u00a0jours'],
    [48 * 3600, '2\u00a0jours'],
    [1234 * 86400, '1\u202f234\u00a0jours'],
  ])('gives %d seconds as %s', (seconds, duration) => {
    expect(formatDuration(seconds)).toBe(duration)
  })
})
