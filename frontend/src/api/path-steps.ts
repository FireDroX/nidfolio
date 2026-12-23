import { apiRequest } from './client'
import type { TranslatedText } from './profile'

export const PATH_STEP_KINDS = ['education', 'experience', 'next'] as const
export const PATH_STEPS_MAX = 30
export const STEP_TITLE_MAX = 120
export const STEP_PLACE_MAX = 120
export const STEP_DESCRIPTION_MAX = 2000
export const TECHNOLOGIES_MAX = 20
export const TECHNOLOGY_MAX = 40

export type PathStepKind = (typeof PATH_STEP_KINDS)[number]

export interface PathStep {
  id: number
  kind: PathStepKind
  title: TranslatedText
  place: string
  startedOn: string | null
  endedOn: string | null
  description: TranslatedText
  stack: string[]
}

export interface PathStepPatch {
  kind?: PathStepKind
  title?: Partial<TranslatedText>
  place?: string
  startedOn?: string | null
  endedOn?: string | null
  description?: Partial<TranslatedText>
  stack?: string[]
}

export type PathStepInput = PathStepPatch & { kind: PathStepKind; place: string }

const PATH = '/api/portfolio/path-steps'

export function listPathSteps(signal?: AbortSignal): Promise<PathStep[]> {
  return apiRequest<PathStep[]>(PATH, { signal })
}

export function createPathStep(input: PathStepInput): Promise<PathStep> {
  return apiRequest<PathStep>(PATH, { method: 'POST', body: input })
}

export function updatePathStep(id: number, patch: PathStepPatch): Promise<PathStep> {
  return apiRequest<PathStep>(`${PATH}/${id}`, { method: 'PATCH', body: patch })
}

export function removePathStep(id: number): Promise<void> {
  return apiRequest<void>(`${PATH}/${id}`, { method: 'DELETE' })
}

export function reorderPathSteps(ids: number[]): Promise<PathStep[]> {
  return apiRequest<PathStep[]>(`${PATH}/order`, { method: 'PUT', body: { pathSteps: ids } })
}
