import { apiRequest, apiUpload } from './client'
import type { PathStepKind } from './path-steps'
import type { Locale, ProfileLink } from './profile'
import type { BundleHandlers, ProjectType } from './projects'
import type { SkillInput } from './skills'

export const CV_MAX_BYTES = 5 * 1024 * 1024

export interface CvImportAvailability {
  available: boolean
  model: string | null
}

export interface CvImportResult {
  expiresAt: string
}

export type CvText = Partial<Record<Locale, string>>

export interface CvProfile {
  headline: CvText | null
  bio: CvText | null
  about: CvText | null
  location: string | null
}

export interface CvPathStep {
  kind: PathStepKind
  title: CvText
  place: string | null
  startedOn: string | null
  endedOn: string | null
  description: CvText | null
  stack: string[]
}

export interface CvProject {
  name: string
  description: CvText
  type: ProjectType | null
  stack: string[]
  demoUrl: string | null
  repoUrl: string | null
}

export interface CvProposal {
  profile: CvProfile
  links: ProfileLink[]
  path: CvPathStep[]
  skills: SkillInput[]
  projects: CvProject[]
  toReview: string[]
}

export interface CvPendingProposal {
  proposal: CvProposal | null
  expiresAt: string | null
}

export interface CvPreviousVersion {
  appliedAt: string
  expiresAt: string
  modified: boolean
}

export type CvSection = 'profile' | 'path' | 'skills'

export interface CvImportChoices {
  proposalExpiresAt: string
  replace?: CvSection[]
  links?: number[]
  projects?: { index: number; demoUrl?: string }[]
  places?: { index: number; place: string }[]
}

const PATH = '/api/cv-imports'

export function getCvImportAvailability(signal?: AbortSignal): Promise<CvImportAvailability> {
  return apiRequest<CvImportAvailability>(PATH, { signal })
}

export function importCv(file: File, handlers: BundleHandlers): Promise<CvImportResult> {
  const form = new FormData()
  form.append('consent', 'true')
  form.append('file', file)
  return apiUpload<CvImportResult>(PATH, { method: 'POST', form, ...handlers })
}

export function getCvProposal(signal?: AbortSignal): Promise<CvPendingProposal> {
  return apiRequest<CvPendingProposal>(`${PATH}/proposal`, { signal })
}

export async function getPreviousCvVersion(signal?: AbortSignal) {
  const answer = await apiRequest<{ previousVersion: CvPreviousVersion | null }>(
    `${PATH}/previous-version`,
    { signal },
  )
  return answer.previousVersion
}

export function applyCvImport(choices: CvImportChoices): Promise<CvPreviousVersion> {
  return apiRequest<CvPreviousVersion>(`${PATH}/apply`, { method: 'POST', body: choices })
}

export function restorePreviousVersion(discardChanges: boolean): Promise<void> {
  const body = discardChanges ? { discardChanges } : {}
  return apiRequest<void>(`${PATH}/previous-version/restore`, { method: 'POST', body })
}
