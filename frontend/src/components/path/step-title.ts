import type { PathStep } from '#api/path-steps'
import type { Locale } from '#api/profile'

export function stepTitle({ title }: PathStep, locale: Locale) {
  return title[locale] ?? title.fr ?? title.en ?? ''
}

export function stepDescription({ description }: PathStep, locale: Locale) {
  return description[locale] ?? description.fr ?? description.en
}
