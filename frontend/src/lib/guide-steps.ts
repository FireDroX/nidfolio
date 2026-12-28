import type { Portfolio } from '#api/portfolio'
import { texts } from '../texts'

export const DEFAULT_HEADLINE = 'Bienvenue sur mon portfolio'

export interface ContentCounts {
  pathSteps: number
  skills: number
  publishedProjects: number
}

type ToDoKey = 'profile' | 'path' | 'skills' | 'projects' | 'publication'

export type GuideStep = { to: string; detail: string } & (
  | { key: ToDoKey; done: boolean }
  | { key: 'appearance'; done: true }
)

type ToDoStep = Extract<GuideStep, { key: ToDoKey }>

export const isToDo = (step: GuideStep): step is ToDoStep => !step.done

export function hasOwnHeadline({ headline, defaultLocale }: Portfolio) {
  const text = headline[defaultLocale]?.trim()
  return Boolean(text) && text !== DEFAULT_HEADLINE
}

export function hasDefaultHeadline({ headline, defaultLocale }: Portfolio) {
  return headline[defaultLocale]?.trim() === DEFAULT_HEADLINE
}

export function guideSteps(
  portfolio: Portfolio,
  { pathSteps, skills, publishedProjects }: ContentCounts,
): GuideStep[] {
  const ownHeadline = hasOwnHeadline(portfolio)
  const published = portfolio.status === 'published'
  const details = texts.home.details

  return [
    { key: 'profile', to: '/profile', done: ownHeadline, detail: details.profile(ownHeadline) },
    { key: 'path', to: '/path', done: pathSteps > 0, detail: details.path(pathSteps) },
    { key: 'skills', to: '/skills', done: skills > 0, detail: details.skills(skills) },
    {
      key: 'projects',
      to: '/projects',
      done: publishedProjects > 0,
      detail: details.projects(publishedProjects),
    },
    {
      key: 'appearance',
      to: '/appearance',
      done: true,
      detail: details.appearance(portfolio.template.name),
    },
    {
      key: 'publication',
      to: '/appearance',
      done: published,
      detail: details.publication(published ? 'online' : ownHeadline ? 'ready' : 'waiting'),
    },
  ]
}
