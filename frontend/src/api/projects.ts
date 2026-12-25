import { apiRequest, apiUpload, type UploadOptions } from './client'
import type { Locale } from './profile'

export const PROJECT_TYPES = ['game', 'webapp', 'tool'] as const
export const PROJECT_NAME_MAX = 120
export const PROJECT_SLUG_MAX = 60
export const PROJECT_DESCRIPTION_MAX = 5000
export const PROJECT_URL_MAX = 500
export const PROJECT_TECHNOLOGIES_MAX = 20
export const PROJECT_TECHNOLOGY_MAX = 40
export const CONTRIBUTORS_MAX = 20
export const CONTRIBUTOR_MAX = 80

export type ProjectType = (typeof PROJECT_TYPES)[number]
export type ProjectDescription = Partial<Record<Locale, string>>

export interface Project {
  id: string
  slug: string
  name: string
  description: ProjectDescription
  type: ProjectType | null
  source: 'static' | 'link' | 'github'
  stack: string[]
  contributors: string[]
  repoUrl: string | null
  demoUrl: string | null
  url: string
  playable: boolean
  published: boolean
  featured: boolean
}

export interface ProjectPatch {
  name?: string
  slug?: string
  description?: ProjectDescription
  type?: ProjectType | null
  stack?: string[]
  contributors?: string[]
  repoUrl?: string | null
  demoUrl?: string | null
  published?: boolean
  featured?: boolean
}

export type ProjectInput = ProjectPatch & { name: string; demoUrl: string }

export type BundleProjectInput = ProjectPatch & { name: string }

export interface ProjectQuota {
  maxProjects: number | null
  maxBundleBytes: number
  maxStorageBytes: number
  usedStorageBytes: number
}

export interface ExternalResource {
  file: string
  url: string
}

export interface BundleResult {
  project: Project
  warnings: ExternalResource[]
}

export type BundleHandlers = Pick<UploadOptions, 'signal' | 'onProgress' | 'onSent'>

type ProjectResponse = Omit<Project, 'id'> & { publicId: string }

const PATH = '/api/portfolio/projects'

const toProject = ({ publicId, ...project }: ProjectResponse): Project => ({
  id: publicId,
  ...project,
})

export async function listProjects(signal?: AbortSignal): Promise<Project[]> {
  return (await apiRequest<ProjectResponse[]>(PATH, { signal })).map(toProject)
}

export function getProjectQuota(signal?: AbortSignal): Promise<ProjectQuota> {
  return apiRequest<ProjectQuota>(`${PATH}/quota`, { signal })
}

async function uploadBundle(
  path: string,
  method: UploadOptions['method'],
  form: FormData,
  handlers: BundleHandlers,
): Promise<BundleResult> {
  const { project, warnings } = await apiUpload<{
    project: ProjectResponse
    warnings: ExternalResource[]
  }>(path, { method, form, ...handlers })
  return { project: toProject(project), warnings }
}

export function createProjectWithBundle(
  input: BundleProjectInput,
  file: File,
  handlers: BundleHandlers,
) {
  const form = new FormData()
  form.append('project', JSON.stringify(input))
  form.append('file', file)
  return uploadBundle(`${PATH}/bundle`, 'POST', form, handlers)
}

export function replaceProjectBundle(id: string, file: File, handlers: BundleHandlers) {
  const form = new FormData()
  form.append('file', file)
  return uploadBundle(`${PATH}/${id}/bundle`, 'PUT', form, handlers)
}

export async function createProject(input: ProjectInput): Promise<Project> {
  const body = { source: 'link', ...input }
  return toProject(await apiRequest<ProjectResponse>(PATH, { method: 'POST', body }))
}

export async function updateProject(id: string, patch: ProjectPatch): Promise<Project> {
  return toProject(
    await apiRequest<ProjectResponse>(`${PATH}/${id}`, { method: 'PATCH', body: patch }),
  )
}

export function removeProject(id: string): Promise<void> {
  return apiRequest<void>(`${PATH}/${id}`, { method: 'DELETE' })
}

export async function reorderProjects(ids: string[]): Promise<Project[]> {
  const body = { projects: ids }
  const saved = await apiRequest<ProjectResponse[]>(`${PATH}/order`, { method: 'PUT', body })
  return saved.map(toProject)
}
