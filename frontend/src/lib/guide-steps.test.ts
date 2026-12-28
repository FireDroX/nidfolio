import { describe, expect, it } from 'vitest'
import type { Portfolio } from '#api/portfolio'
import { PORTFOLIO } from '../test/api'
import {
  DEFAULT_HEADLINE,
  guideSteps,
  hasDefaultHeadline,
  hasOwnHeadline,
  type ContentCounts,
} from './guide-steps'

const service = Object.values(
  import.meta.glob<string>('../../../backend/src/portfolios/services/portfolios.service.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)

const NOTHING = { pathSteps: 0, skills: 0, publishedProjects: 0 }

const portfolio = (changes: Partial<Portfolio> = {}): Portfolio => ({
  ...(PORTFOLIO as Portfolio),
  ...changes,
})

const steps = (counts: Partial<ContentCounts> = {}, changes: Partial<Portfolio> = {}) =>
  guideSteps(portfolio(changes), { ...NOTHING, ...counts })

const summary = (list: ReturnType<typeof steps>) =>
  list.map(({ key, to, done, detail }) => [key, to, done, detail])

describe('guideSteps', () => {
  it('lists the six steps of a new portfolio', () => {
    expect(summary(steps())).toEqual([
      ['profile', '/profile', false, 'Accroche par défaut à remplacer'],
      ['path', '/path', false, 'Aucune étape'],
      ['skills', '/skills', false, 'Aucune compétence'],
      ['projects', '/projects', false, 'Aucun projet publié'],
      ['appearance', '/appearance', true, 'Modèle Minimal'],
      ['publication', '/appearance', false, 'Après votre accroche'],
    ])
  })

  it.each([
    [1, ['1 étape', '1 compétence', '1 projet publié']],
    [2, ['2 étapes', '2 compétences', '2 projets publiés']],
  ])('marks the content as done and counts %i', (count, details) => {
    const list = steps({ pathSteps: count, skills: count, publishedProjects: count })

    expect(list.slice(1, 4).map((step) => [step.done, step.detail])).toEqual(
      details.map((detail) => [true, detail]),
    )
  })

  it('is ready to publish with an own headline', () => {
    const list = steps({}, { headline: { fr: 'Je cherche un stage' } })

    expect(list[0]).toMatchObject({ done: true, detail: 'Nom et accroche remplis' })
    expect(list[5]).toMatchObject({ done: false, detail: 'Vous pouvez publier' })
  })

  it('knows a published portfolio', () => {
    expect(steps({}, { status: 'published' })[5]).toMatchObject({ done: true, detail: 'En ligne' })
  })
})

describe('hasOwnHeadline', () => {
  it.each([
    ['the default', { fr: DEFAULT_HEADLINE }, 'fr', false],
    ['the default with spaces', { fr: ` ${DEFAULT_HEADLINE} ` }, 'fr', false],
    ['blank', { fr: '  ' }, 'fr', false],
    ['absent in the default language', { fr: 'Bonjour' }, 'en', false],
    ['written', { fr: 'Bonjour' }, 'fr', true],
    ['written in English', { fr: DEFAULT_HEADLINE, en: 'Hello' }, 'en', true],
  ])('reads a headline that is %s', (_, headline, defaultLocale, expected) => {
    expect(hasOwnHeadline(portfolio({ headline, defaultLocale }))).toBe(expected)
  })

  it('knows the headline the server gives to a new portfolio', () => {
    expect(service).toHaveLength(1)
    expect(service[0]).toContain(`'${DEFAULT_HEADLINE}'`)
  })
})

describe('hasDefaultHeadline', () => {
  it.each([
    ['the default', { fr: DEFAULT_HEADLINE }, 'fr', true],
    ['the default with spaces', { fr: ` ${DEFAULT_HEADLINE} ` }, 'fr', true],
    ['blank', { fr: '  ' }, 'fr', false],
    ['absent in the default language', { fr: DEFAULT_HEADLINE }, 'en', false],
    ['written', { fr: 'Bonjour' }, 'fr', false],
    ['written in English', { fr: DEFAULT_HEADLINE, en: 'Hello' }, 'en', false],
  ])('reads a headline that is %s', (_, headline, defaultLocale, expected) => {
    expect(hasDefaultHeadline(portfolio({ headline, defaultLocale }))).toBe(expected)
  })
})
