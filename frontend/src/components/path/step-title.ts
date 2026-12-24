import type { PathStep } from '#api/path-steps'
import type { Locale } from '#api/profile'

export function stepTitle({ title }: PathStep, locale: Locale) {
  return title[locale] ?? title.fr ?? title.en ?? ''
}
