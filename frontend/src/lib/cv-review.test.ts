import { describe, expect, it } from 'vitest'
import type { CvProposal } from '#api/cv-imports'
import {
  erasedLocales,
  hasInput,
  inDefaultLocale,
  NO_CHOICE,
  proposedSections,
  stepsMissingPlace,
  toImportChoices,
} from './cv-review'

const step = (place: string | null) => ({
  kind: 'education' as const,
  title: { fr: 'BUT' },
  place,
  startedOn: null,
  endedOn: null,
  description: null,
  stack: [],
})

const project = (demoUrl: string | null) => ({
  name: 'Jeu',
  description: {},
  type: null,
  stack: [],
  demoUrl,
  repoUrl: null,
})

const PROPOSAL: CvProposal = {
  profile: { headline: null, bio: null, about: null, location: null },
  links: [],
  path: [step('Lyon'), step(null)],
  skills: [],
  projects: [project(null), project('https://example.com/')],
  toReview: [],
}

describe('CV review helpers', () => {
  it('knows which sections the proposal fills', () => {
    expect(proposedSections(PROPOSAL)).toEqual({ profile: false, path: true, skills: false })
    const profile = { ...PROPOSAL.profile, location: 'Lyon' }
    expect(proposedSections({ ...PROPOSAL, profile }).profile).toBe(true)
  })

  it('copies the other language into the default one, never over a text', () => {
    expect(inDefaultLocale({ en: 'Developer' }, 'fr')).toEqual({
      fr: 'Developer',
      en: 'Developer',
    })
    expect(inDefaultLocale({ fr: 'Dev', en: 'Developer' }, 'fr')).toEqual({
      fr: 'Dev',
      en: 'Developer',
    })
  })

  it('names the languages a replacement would erase', () => {
    expect(erasedLocales({ fr: 'Bio', en: 'Bio' }, { fr: 'Nouvelle' })).toEqual(['en'])
    expect(erasedLocales({ fr: 'Bio', en: null }, { en: 'New' })).toEqual(['fr'])
  })

  it.each([
    ['nothing typed', undefined, [1]],
    ['only spaces', '   ', [1]],
    ['too long a place', 'a'.repeat(121), [1]],
    ['a place of the longest length, spaces around', ` ${'é'.repeat(120)} `, []],
  ])('counts a step without a place with %s', (_, typed, missing) => {
    expect(stepsMissingPlace(PROPOSAL, { 1: typed })).toEqual(missing)
  })

  it('leaves the path out while a place is missing', () => {
    const choices = {
      ...NO_CHOICE,
      replace: { profile: false, path: true, skills: false },
      links: [2, 0],
    }
    expect(toImportChoices(PROPOSAL, 'expiry', choices)).toEqual({
      proposalExpiresAt: 'expiry',
      links: [0, 2],
    })
  })

  it('sends trimmed places and addresses, only where the proposal lacks them', () => {
    const choices = {
      ...NO_CHOICE,
      replace: { profile: false, path: true, skills: false },
      projects: [1, 0],
      addresses: { 0: ' https://jeu.example.com ', 1: 'https://ignored.example.com' },
      places: { 0: 'Ignored', 1: ' Nantes ' },
    }
    expect(toImportChoices(PROPOSAL, 'expiry', choices)).toEqual({
      proposalExpiresAt: 'expiry',
      replace: ['path'],
      projects: [{ index: 0, demoUrl: 'https://jeu.example.com' }, { index: 1 }],
      places: [{ index: 1, place: 'Nantes' }],
    })
  })

  it('counts any choice or typed value as input', () => {
    expect(hasInput(NO_CHOICE)).toBe(false)
    expect(hasInput({ ...NO_CHOICE, places: { 1: '' } })).toBe(false)
    expect(hasInput({ ...NO_CHOICE, places: { 1: 'L' } })).toBe(true)
    expect(hasInput({ ...NO_CHOICE, links: [0] })).toBe(true)
  })
})
