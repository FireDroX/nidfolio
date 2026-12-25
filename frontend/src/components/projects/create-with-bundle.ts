import { ApiError, asApiError, isAbortError, UnreadableFileError } from '#api/client'
import {
  createProjectWithBundle,
  listProjects,
  removeProject,
  type BundleHandlers,
  type BundleProjectInput,
  type BundleSource,
  type ExternalResource,
  type Project,
} from '#api/projects'
import { isInterrupted } from '#lib/bundle-error-text'

export const SETTLE_MS = 1000

export const waitForServer = () => new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS))

export interface BundleCreation {
  project: Project
  warnings: ExternalResource[]
  ignored?: string[]
  connectionLost?: boolean
  cancelFailed?: boolean
}

export interface Uncertainty {
  knownIds?: ReadonlySet<string>
}

export class UnconfirmedCancelError extends ApiError {
  constructor() {
    super('network')
  }
}

function findCreated(
  projects: Project[],
  knownIds: ReadonlySet<string>,
  { name, slug }: BundleProjectInput,
) {
  return projects.find(
    (project) =>
      !knownIds.has(project.id) &&
      project.source === 'static' &&
      project.name === name.trim() &&
      (!slug || project.slug === slug),
  )
}

export async function createWithBundle(
  input: BundleProjectInput,
  source: BundleSource,
  handlers: Required<BundleHandlers>,
  uncertainty: Uncertainty,
): Promise<BundleCreation> {
  const listed = await listProjects()
  const late = uncertainty.knownIds && findCreated(listed, uncertainty.knownIds, input)
  if (late) {
    uncertainty.knownIds = undefined
    return { project: late, warnings: [], connectionLost: true }
  }
  const knownIds = uncertainty.knownIds ?? new Set(listed.map((project) => project.id))
  let sent = false
  try {
    const created = await createProjectWithBundle(input, source, {
      ...handlers,
      onSent: () => {
        sent = true
        handlers.onSent()
      },
    })
    uncertainty.knownIds = undefined
    return created
  } catch (error) {
    const aborted = isAbortError(error)
    if (aborted && !sent) {
      throw error
    }
    const failure = asApiError(error)
    if (failure instanceof UnreadableFileError) {
      throw failure
    }
    if (!aborted && !isInterrupted(failure)) {
      if (failure.code !== 'upload_in_progress') {
        uncertainty.knownIds = undefined
      }
      throw failure
    }
    uncertainty.knownIds = knownIds
    return settle(input, handlers.signal, uncertainty, knownIds, failure)
  }
}

async function settle(
  input: BundleProjectInput,
  signal: AbortSignal,
  uncertainty: Uncertainty,
  knownIds: ReadonlySet<string>,
  failure: ApiError,
): Promise<BundleCreation> {
  await waitForServer()
  const listed = await listProjects().catch(() => undefined)
  if (!listed) {
    throw signal.aborted ? new UnconfirmedCancelError() : failure
  }
  const match = findCreated(listed, knownIds, input)
  if (!signal.aborted) {
    if (!match) {
      throw failure
    }
    uncertainty.knownIds = undefined
    return { project: match, warnings: [], connectionLost: true }
  }
  if (match) {
    uncertainty.knownIds = undefined
    try {
      await removeProject(match.id)
    } catch (error) {
      if (asApiError(error).status !== 404) {
        return { project: match, warnings: [], cancelFailed: true }
      }
    }
  }
  throw new DOMException('The upload was cancelled', 'AbortError')
}
