import type { CvImportChoices, CvProposal, CvSection, CvText } from '#api/cv-imports'
import { STEP_PLACE_MAX } from '#api/path-steps'
import { LOCALES, type Locale } from '#api/profile'

const SECTIONS: CvSection[] = ['profile', 'path', 'skills']

export interface CvChoices {
  replace: Record<CvSection, boolean>
  links: number[]
  projects: number[]
  addresses: Partial<Record<number, string>>
  places: Partial<Record<number, string>>
}

export const NO_CHOICE: CvChoices = {
  replace: { profile: false, path: false, skills: false },
  links: [],
  projects: [],
  addresses: {},
  places: {},
}

export function proposedSections({ profile, path, skills }: CvProposal) {
  return {
    profile: Object.values(profile).some(Boolean),
    path: path.length > 0,
    skills: skills.length > 0,
  }
}

export function inDefaultLocale(text: CvText, locale: Locale): CvText {
  return { ...text, [locale]: text[locale] ?? Object.values(text)[0] }
}

export function erasedLocales(
  current: Partial<Record<Locale, string | null>>,
  written: CvText,
) {
  return LOCALES.filter((locale) => current[locale] && !written[locale])
}

export function stepsMissingPlace({ path }: CvProposal, places: CvChoices['places']) {
  return path.flatMap(({ place }, index) => {
    const typed = [...(places[index] ?? '').trim()].length
    return place === null && (typed === 0 || typed > STEP_PLACE_MAX) ? [index] : []
  })
}

export function replacedSections(proposal: CvProposal, { replace, places }: CvChoices) {
  const complete = stepsMissingPlace(proposal, places).length === 0
  return SECTIONS.filter((section) => replace[section] && (section !== 'path' || complete))
}

export function toImportChoices(
  proposal: CvProposal,
  proposalExpiresAt: string,
  choices: CvChoices,
): CvImportChoices {
  const replace = replacedSections(proposal, choices)
  const ascending = (indexes: number[]) => [...indexes].sort((a, b) => a - b)
  const links = ascending(choices.links)
  const projects = ascending(choices.projects).map((index) =>
    proposal.projects[index].demoUrl === null
      ? { index, demoUrl: (choices.addresses[index] ?? '').trim() }
      : { index },
  )
  const places = replace.includes('path')
    ? proposal.path.flatMap(({ place }, index) =>
        place === null ? [{ index, place: (choices.places[index] ?? '').trim() }] : [],
      )
    : []
  return {
    proposalExpiresAt,
    ...(replace.length > 0 && { replace }),
    ...(links.length > 0 && { links }),
    ...(projects.length > 0 && { projects }),
    ...(places.length > 0 && { places }),
  }
}

export function hasInput({ replace, links, projects, addresses, places }: CvChoices) {
  return (
    Object.values(replace).some(Boolean) ||
    links.length > 0 ||
    projects.length > 0 ||
    [...Object.values(addresses), ...Object.values(places)].some(Boolean)
  )
}
