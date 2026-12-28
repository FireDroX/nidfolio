import { apiBlob, apiRequest, apiUpload, asApiError, type UploadOptions } from './client'
import type { Locale } from './profile'

export const PROJECT_TYPES = ['game', 'webapp', 'tool'] as const
export const PROJECT_NAME_MAX = 120
export const PROJECT_SLUG_MAX = 60
export const PROJECT_SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/
export const PROJECT_DESCRIPTION_MAX = 5000
export const PROJECT_URL_MAX = 500
export const PROJECT_TECHNOLOGIES_MAX = 20
export const PROJECT_TECHNOLOGY_MAX = 40
export const CONTRIBUTORS_MAX = 20
export const CONTRIBUTOR_MAX = 80
export const IMPORT_MAX = 30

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
  imageVersion: string | null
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
  ignored?: string[]
}

export interface RepositoryFolder {
  repositoryId: number
  folder: string
}

export type BundleSource = File | RepositoryFolder

export interface GithubFolders {
  folders: string[]
  truncated: boolean
}

export interface GithubRepository {
  id: number
  name: string
  description: string | null
  language: string | null
  url: string
  fork: boolean
  pushedAt: string | null
  imported: boolean
}

export interface GithubRepositories {
  repositories: GithubRepository[]
  truncated: boolean
}

export interface ImportResult {
  id: number
  status: number
  error?: string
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

type BundleResponse = Omit<BundleResult, 'project'> & { project: ProjectResponse }

const toBundleResult = ({ project, ...result }: BundleResponse): BundleResult => ({
  ...result,
  project: toProject(project),
})

async function uploadBundle(
  path: string,
  method: UploadOptions['method'],
  form: FormData,
  handlers: BundleHandlers,
): Promise<BundleResult> {
  return toBundleResult(await apiUpload<BundleResponse>(path, { method, form, ...handlers }))
}

async function publishFolder(
  path: string,
  method: UploadOptions['method'],
  body: unknown,
  { signal, onSent }: BundleHandlers,
): Promise<BundleResult> {
  const answer = apiRequest<BundleResponse>(path, { method, body, signal })
  onSent?.()
  return toBundleResult(await answer)
}

export function createProjectWithBundle(
  input: BundleProjectInput,
  source: BundleSource,
  handlers: BundleHandlers,
) {
  if (!(source instanceof File)) {
    const body = { project: input, ...source }
    return publishFolder(`${PATH}/bundle/github`, 'POST', body, handlers)
  }
  const form = new FormData()
  form.append('project', JSON.stringify(input))
  form.append('file', source)
  return uploadBundle(`${PATH}/bundle`, 'POST', form, handlers)
}

export function replaceProjectBundle(id: string, source: BundleSource, handlers: BundleHandlers) {
  if (!(source instanceof File)) {
    return publishFolder(`${PATH}/${id}/bundle/github`, 'PUT', source, handlers)
  }
  const form = new FormData()
  form.append('file', source)
  return uploadBundle(`${PATH}/${id}/bundle`, 'PUT', form, handlers)
}

export function listGithubFolders(repositoryId: number, signal?: AbortSignal) {
  return apiRequest<GithubFolders>(`${PATH}/github/${repositoryId}/folders`, { signal })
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

export function getProjectImage(id: string, signal: AbortSignal): Promise<Blob> {
  return apiBlob(`${PATH}/${id}/image`, { signal })
}

export function saveProjectImage(id: string, file: File): Promise<{ imageVersion: string }> {
  const body = new FormData()
  body.append('file', file)
  return apiRequest<{ imageVersion: string }>(`${PATH}/${id}/image`, { method: 'PUT', body })
}

export function removeProjectImage(id: string): Promise<void> {
  return apiRequest<void>(`${PATH}/${id}/image`, { method: 'DELETE' })
}

export async function reorderProjects(ids: string[]): Promise<Project[]> {
  const body = { projects: ids }
  const saved = await apiRequest<ProjectResponse[]>(`${PATH}/order`, { method: 'PUT', body })
  return saved.map(toProject)
}

export function listGithubRepositories(signal?: AbortSignal): Promise<GithubRepositories> {
  return apiRequest<GithubRepositories>(`${PATH}/github`, { signal })
}

export async function importGithubRepositories(
  repositories: number[],
  signal?: AbortSignal,
): Promise<ImportResult[]> {
  try {
    const options = { method: 'POST', body: { repositories }, signal } as const
    return (await apiRequest<{ results: ImportResult[] }>(`${PATH}/github`, options)).results
  } catch (error) {
    const { results } = asApiError(error)
    if (Array.isArray(results) && results.length > 0) {
      return results as ImportResult[]
    }
    throw error
  }
}
