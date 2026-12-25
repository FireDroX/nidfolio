import { LOCALES, type Locale } from '#api/profile'
import {
  CONTRIBUTOR_MAX,
  CONTRIBUTORS_MAX,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  PROJECT_SLUG_MAX,
  PROJECT_TECHNOLOGIES_MAX,
  PROJECT_TECHNOLOGY_MAX,
  PROJECT_URL_MAX,
  type Project,
  type BundleProjectInput,
  type BundleSource,
  type ProjectInput,
  type ProjectPatch,
  type ProjectType,
} from '#api/projects'
import type { RepositoryChoice } from '#components/projects/FolderPicker'
import type { FileSource } from '#components/projects/SourceChoice'
import type { FieldErrors } from '#hooks/useEditForm'
import { addressError } from '#lib/address-error'
import { lengthError } from '#lib/length-error'
import { linesError, parseLines } from '#lib/line-list'
import { texts } from '../../texts'

const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/
const ADDRESS_PATTERN = /^https:\/\/[^\s\p{Cc}\\]+$/u

export interface ProjectDraft {
  name: string
  slug: string
  type: ProjectType | ''
  description: Record<Locale, string>
  stack: string
  contributors: string
  demoUrl: string
  repoUrl: string
  files: FileSource
  file: File | null
  repository: RepositoryChoice | null
  image: File | null
}

const BLANK: ProjectDraft = {
  name: '',
  slug: '',
  type: '',
  description: { fr: '', en: '' },
  stack: '',
  contributors: '',
  demoUrl: '',
  repoUrl: '',
  files: 'none',
  file: null,
  repository: null,
  image: null,
}

export function toDraft(project?: Project): ProjectDraft {
  if (!project) {
    return BLANK
  }
  const { name, slug, type, description, stack, contributors, demoUrl, repoUrl } = project
  return {
    name,
    slug,
    type: type ?? '',
    description: { fr: description.fr ?? '', en: description.en ?? '' },
    stack: stack.join('\n'),
    contributors: contributors.join('\n'),
    demoUrl: demoUrl ?? '',
    repoUrl: repoUrl ?? '',
    files: 'none',
    file: null,
    repository: null,
    image: null,
  }
}

const changedLocales = (draft: ProjectDraft, saved: ProjectDraft) =>
  LOCALES.filter((locale) => draft.description[locale] !== saved.description[locale])

export function toPatch(draft: ProjectDraft, saved: ProjectDraft): ProjectPatch {
  const patch: ProjectPatch = {}
  if (draft.name !== saved.name) {
    patch.name = draft.name
  }
  if (draft.slug !== saved.slug) {
    patch.slug = draft.slug
  }
  if (draft.type !== saved.type) {
    patch.type = draft.type || null
  }
  if (changedLocales(draft, saved).length > 0) {
    patch.description = Object.fromEntries(
      LOCALES.filter((locale) => draft.description[locale].trim()).map((locale) => [
        locale,
        draft.description[locale],
      ]),
    )
  }
  for (const field of ['stack', 'contributors'] as const) {
    const lines = parseLines(draft[field])
    if (lines.join('\n') !== parseLines(saved[field]).join('\n')) {
      patch[field] = lines
    }
  }
  for (const field of ['demoUrl', 'repoUrl'] as const) {
    const address = draft[field].trim()
    if (address !== saved[field].trim()) {
      patch[field] = address || null
    }
  }
  return patch
}

export function toInput(draft: ProjectDraft): ProjectInput {
  return { ...toPatch(draft, BLANK), name: draft.name, demoUrl: draft.demoUrl.trim() }
}

export function toBundleInput(draft: ProjectDraft): BundleProjectInput {
  return { ...toPatch(draft, BLANK), name: draft.name }
}

export function chosenSource(
  files: FileSource,
  file: File | null,
  repository: RepositoryChoice | null,
): BundleSource | null {
  if (files === 'zip') {
    return file
  }
  if (files !== 'repository' || !repository || repository.folder === null) {
    return null
  }
  return { repositoryId: repository.repositoryId, folder: repository.folder }
}

export const isSame = (draft: ProjectDraft, saved: ProjectDraft) =>
  draft.file === saved.file &&
  draft.repository === saved.repository &&
  draft.image === saved.image &&
  Object.keys(toPatch(draft, saved)).length === 0

export const requiredAddresses = (source: Project['source'] | undefined, files: FileSource) => ({
  demoUrl: source === 'link' || (source === undefined && files === 'none'),
  repoUrl: source === 'github',
})

function addressProblem(value: string, required: boolean) {
  const address = value.trim()
  if (!address && !required) {
    return undefined
  }
  return (
    addressError(address) ??
    lengthError(address, PROJECT_URL_MAX) ??
    (ADDRESS_PATTERN.test(address) ? undefined : texts.projects.addressFormat)
  )
}

function slugProblem(slug: string, editing: boolean) {
  if (!slug) {
    return editing ? texts.projects.slugRequired : undefined
  }
  return (
    lengthError(slug, PROJECT_SLUG_MAX) ??
    (SLUG_PATTERN.test(slug) ? undefined : texts.projects.slugFormat)
  )
}

export function validate(draft: ProjectDraft, source?: Project['source']) {
  const required = requiredAddresses(source, draft.files)
  const problems: Record<string, string | undefined> = {
    name: draft.name.trim()
      ? lengthError(draft.name, PROJECT_NAME_MAX)
      : texts.projects.nameRequired,
    slug: slugProblem(draft.slug, source !== undefined),
    stack: linesError(draft.stack, {
      max: PROJECT_TECHNOLOGIES_MAX,
      maxLength: PROJECT_TECHNOLOGY_MAX,
      tooMany: texts.projects.tooManyTechnologies,
      tooLong: texts.projects.technologyTooLong,
    }),
    contributors: linesError(draft.contributors, {
      max: CONTRIBUTORS_MAX,
      maxLength: CONTRIBUTOR_MAX,
      tooMany: texts.projects.tooManyContributors,
      tooLong: texts.projects.contributorTooLong,
    }),
    demoUrl: addressProblem(draft.demoUrl, required.demoUrl),
    repoUrl: addressProblem(draft.repoUrl, required.repoUrl),
  }
  for (const locale of LOCALES) {
    problems[`description.${locale}`] = lengthError(
      draft.description[locale],
      PROJECT_DESCRIPTION_MAX,
    )
  }
  if (source === undefined && draft.files !== 'none') {
    const missing = !chosenSource(draft.files, draft.file, draft.repository)
    if (missing && draft.files === 'zip') {
      problems.file = texts.projects.bundle.missingFile
    } else if (missing) {
      problems.repository = texts.projects.bundle.folder.missing
    }
  }
  const errors: FieldErrors = {}
  for (const [key, problem] of Object.entries(problems)) {
    if (problem) {
      errors[key] = problem
    }
  }
  return errors
}

export function mapServerError(
  field: string,
  draft: ProjectDraft,
  saved: ProjectDraft,
  defaultLocale: Locale,
  status?: number,
): FieldErrors | undefined {
  if (field === 'description') {
    const locales = changedLocales(draft, saved)
    const locale = locales.length === 1 ? locales[0] : defaultLocale
    return locales.length > 0 ? { [`description.${locale}`]: texts.form.refused } : undefined
  }
  if (field === 'slug' && status === 409) {
    return { slug: texts.projects.slugTaken }
  }
  const fields = ['name', 'slug', 'type', 'stack', 'contributors', 'demoUrl', 'repoUrl']
  return fields.includes(field) ? { [field]: texts.form.refused } : undefined
}
