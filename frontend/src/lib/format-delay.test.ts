import { describe, expect, it } from 'vitest'
import { reportTexts } from '#report/texts'
import { texts } from '#texts'
import { formatDelay } from './format-delay'

describe('formatDelay', () => {
  it.each([
    [1, '1 seconde'],
    [2, '2 secondes'],
    [119, '119 secondes'],
    [120, '2 minutes'],
    [121, '3 minutes'],
    [3412, '57 minutes'],
    [3600, '60 minutes'],
  ])('gives %i seconds as %s', (seconds, delay) => {
    expect(formatDelay(seconds, 'seconde')).toBe(delay)
  })

  it('words the refusals of the dashboard and of the report page', () => {
    expect(texts.apiErrors.rateLimited(3412)).toBe(
      'Trop de requêtes. Réessayez dans 57 minutes.',
    )
    expect(reportTexts.fr.errors.rateLimited(3412)).toBe(
      'Trop de signalements envoyés. Réessayez dans 57 minutes.',
    )
    expect(reportTexts.en.errors.rateLimited(1)).toBe(
      'Too many reports sent. Try again in 1 second.',
    )
    expect(reportTexts.en.errors.rateLimited(3600)).toBe(
      'Too many reports sent. Try again in 60 minutes.',
    )
    expect(reportTexts.fr.errors.rateLimited()).toBe(
      'Trop de signalements envoyés. Réessayez plus tard.',
    )
    expect(reportTexts.en.errors.rateLimited()).toBe(
      'Too many reports sent. Try again later.',
    )
  })
})
