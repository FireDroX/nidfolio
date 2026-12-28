import { useId, useRef } from 'react'
import { ApiError, asApiError } from '#api/client'
import type { Locale } from '#api/profile'
import {
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  PROJECT_SLUG_MAX,
  PROJECT_TYPES,
  PROJECT_URL_MAX,
  type Project,
  type ProjectType,
} from '#api/projects'
import type { ItemFormProps } from '#components/form/CollectionList'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { TranslatedField } from '#components/form/TranslatedField'
import { BundleHelp } from '#components/projects/BundleHelp'
import { BundlePicker } from '#components/projects/BundlePicker'
import { FolderPicker, type RepositoryChoice } from '#components/projects/FolderPicker'
import { ProjectImageField } from '#components/projects/ProjectImageField'
import { SourceChoice } from '#components/projects/SourceChoice'
import { UnconfirmedCancelError, type Uncertainty } from '#components/projects/create-with-bundle'
import {
  chosenSource,
  isSame,
  mapServerError,
  requiredAddresses,
  toBundleInput,
  toDraft,
  toInput,
  toPatch,
  validate,
  type ProjectDraft,
} from '#components/projects/project-draft'
import { UploadProgress } from '#components/projects/UploadProgress'
import { Input } from '#components/ui/input'
import { NativeSelect } from '#components/ui/native-select'
import { Textarea } from '#components/ui/textarea'
import { LimitReachedError } from '#hooks/useCollection'
import { useEditForm } from '#hooks/useEditForm'
import type { ProjectBundles } from '#hooks/useProjectBundles'
import { UploadCancelledError, useUpload } from '#hooks/useUpload'
import { apiErrorText } from '#lib/api-error-text'
import { bundleErrorText, isInterrupted } from '#lib/bundle-error-text'
import { texts } from '../../texts'

interface ProjectFormProps extends ItemFormProps<Project> {
  bundles: ProjectBundles
  portfolioUrl: string
  defaultLocale: Locale
  saveDescribedBy?: string
}

function imageRefusal(status: number | undefined) {
  const labels = texts.projects.image
  if (status === 413) {
    return labels.tooLarge
  }
  return status === 409 ? labels.inProgress : labels.refused
}

export function ProjectForm({
  item,
  bundles,
  portfolioUrl,
  defaultLocale,
  saveDescribedBy,
  onSaved,
  onCancel,
}: ProjectFormProps) {
  const oldLinkId = useId()
  const labels = texts.projects
  const { collection } = bundles
  const maxBytes = bundles.quota?.maxBundleBytes
  const upload = useUpload()
  const uncertainty = useRef<Uncertainty>({})
  const sentImage = useRef<File>(null)

  const sendImage = async (id: string, file: File) => {
    try {
      await bundles.saveImage(id, file)
    } catch (failure) {
      const { kind, status, code } = asApiError(failure)
      if (status === 413 || code === 'upload_in_progress') {
        throw new ApiError(kind, status, { field: 'file' })
      }
      throw failure
    }
    sentImage.current = file
  }

  const saveChanges = async (current: Project, draft: ProjectDraft, saved: ProjectDraft) => {
    if (draft.image && draft.image !== sentImage.current) {
      await sendImage(current.id, draft.image)
    }
    const patch = toPatch(draft, saved)
    return Object.keys(patch).length > 0 ? collection.update(current.id, patch) : current
  }

  const savedAlone = (draft: ProjectDraft) =>
    draft.image && draft.image === sentImage.current ? labels.image.savedAlone : undefined

  const form = useEditForm<ProjectDraft>({
    initial: () => toDraft(item),
    isSame,
    validate: (draft) => validate(draft, item?.source),
    mapServerError: (field, draft, saved, status, error) => {
      if (field !== 'file') {
        return mapServerError(field, draft, saved, defaultLocale, status)
      }
      if (item) {
        return { image: imageRefusal(status) }
      }
      return draft.files === 'repository'
        ? { repository: bundleErrorText(error, true) }
        : { file: bundleErrorText(error) }
    },
    describeRefusal: savedAlone,
    describeFailure: (error, draft) => {
      const alone = savedAlone(draft)
      if (alone) {
        return `${alone} ${apiErrorText(error)}`
      }
      if (error instanceof LimitReachedError) {
        return labels.limitReached
      }
      if (!chosenSource(draft.files, draft.file, draft.repository)) {
        return undefined
      }
      if (error instanceof UploadCancelledError) {
        return labels.bundle.cancelled
      }
      return error instanceof UnconfirmedCancelError
        ? labels.bundle.cancelUnconfirmed
        : bundleErrorText(error, draft.files === 'repository')
    },
    frozenWhileSaving: true,
    save: async (draft, saved) => {
      const source = chosenSource(draft.files, draft.file, draft.repository)
      const project = item
        ? await saveChanges(item, draft, saved)
        : source
          ? await upload.run((handlers) =>
              bundles.create(toBundleInput(draft), source, handlers, uncertainty.current),
            )
          : await collection.create(toInput(draft))
      if (!project) {
        return saved
      }
      onSaved(project)
      return toDraft(project)
    },
  })
  const { draft, saved, errors, change } = form
  const required = requiredAddresses(item?.source, draft.files)
  const retrying =
    chosenSource(draft.files, draft.file, draft.repository) &&
    form.failure &&
    isInterrupted(form.failure)
  const movesPublishedPage = item?.published === true && draft.slug !== saved.slug

  const chooseRepository = (repository: RepositoryChoice | null) => {
    const filled = draft.repoUrl.trim() && draft.repoUrl !== draft.repository?.url
    const repoUrl = filled || !repository ? draft.repoUrl : repository.url
    change({ ...draft, repository, repoUrl }, 'repository', 'repoUrl', 'demoUrl')
  }

  const addressField = (field: 'demoUrl' | 'repoUrl', label: string, hint: string) => (
    <Field
      label={label}
      limit={{ value: draft[field].trim(), max: PROJECT_URL_MAX }}
      hint={
        required[field]
          ? `${!item && field === 'demoUrl' ? labels.requiredWithoutFile : labels.required} ${hint}`
          : hint
      }
      error={errors[field]}
    >
      {(control) => (
        <Input
          {...control}
          type="url"
          autoCapitalize="none"
          spellCheck={false}
          aria-required={required[field] || undefined}
          value={draft[field]}
          onChange={(event) => change({ ...draft, [field]: event.target.value }, field)}
        />
      )}
    </Field>
  )

  const listField = (field: 'stack' | 'contributors', label: string, hint: string) => (
    <Field label={label} hint={hint} error={errors[field]}>
      {(control) => (
        <Textarea
          {...control}
          rows={4}
          value={draft[field]}
          onChange={(event) => change({ ...draft, [field]: event.target.value }, field)}
        />
      )}
    </Field>
  )

  return (
    <EditSection
      title={item ? labels.editHeading(item.name) : labels.newHeading}
      heading={item ? 'h3' : 'h2'}
      saveLabel={
        item ? texts.collection.save : retrying ? texts.common.retry : texts.collection.create
      }
      saveDescribedBy={saveDescribedBy}
      form={form}
      onCancel={onCancel}
    >
      <Field
        label={labels.name}
        limit={{ value: draft.name, max: PROJECT_NAME_MAX }}
        hint={labels.required}
        error={errors.name}
      >
        {(control) => (
          <Input
            {...control}
            aria-required
            autoComplete="off"
            value={draft.name}
            onChange={(event) => change({ ...draft, name: event.target.value }, 'name')}
          />
        )}
      </Field>
      <div className="flex min-w-0 flex-col gap-1">
        <Field
          label={labels.address}
          limit={{ value: draft.slug, max: PROJECT_SLUG_MAX }}
          hint={
            <>
              {labels.addressHint} {!item && `${labels.addressFromName} `}
              {labels.addressPreview}{' '}
              <span className="break-all">{`${portfolioUrl}/projects/${draft.slug || '…'}`}</span>
            </>
          }
          error={errors.slug}
        >
          {(control) => (
            <Input
              {...control}
              aria-describedby={`${control['aria-describedby']} ${oldLinkId}`}
              aria-required={item !== undefined || undefined}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              value={draft.slug}
              onChange={(event) => change({ ...draft, slug: event.target.value }, 'slug')}
            />
          )}
        </Field>
        <p
          id={oldLinkId}
          role="status"
          className="border-l-4 border-destructive px-3 py-2.5 text-sm empty:sr-only"
        >
          {movesPublishedPage && labels.oldLink}
        </p>
      </div>
      <Field label={labels.type} error={errors.type}>
        {(control) => (
          <NativeSelect
            {...control}
            value={draft.type}
            onChange={(event) =>
              change({ ...draft, type: event.target.value as ProjectType | '' }, 'type')
            }
          >
            <option value="">{labels.noType}</option>
            {PROJECT_TYPES.map((type) => (
              <option key={type} value={type}>
                {labels.types[type]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <TranslatedField
        label={labels.description}
        value={draft.description}
        max={PROJECT_DESCRIPTION_MAX}
        rows={5}
        defaultLocale={defaultLocale}
        errors={{ fr: errors['description.fr'], en: errors['description.en'] }}
        onChange={(locale, value) =>
          change(
            { ...draft, description: { ...draft.description, [locale]: value } },
            `description.${locale}`,
          )
        }
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] items-start gap-4">
        {listField('stack', labels.stack, labels.stackHint)}
        {listField('contributors', labels.contributors, labels.contributorsHint)}
      </div>
      {!item && maxBytes !== undefined && (
        <>
          <SourceChoice
            options={['none', 'repository', 'zip']}
            value={draft.files}
            frozen={form.saving}
            onChange={(files) =>
              change({ ...draft, files }, 'file', 'repository', 'demoUrl')
            }
          />
          {draft.files === 'repository' && (
            <FolderPicker
              value={draft.repository}
              error={errors.repository}
              frozen={form.saving}
              onChange={chooseRepository}
            />
          )}
          {draft.files === 'zip' && (
            <>
              <BundlePicker
                label={labels.bundle.field}
                file={draft.file}
                maxBytes={maxBytes}
                error={errors.file}
                frozen={form.saving}
                onChange={(file) => change({ ...draft, file }, 'file', 'demoUrl')}
              />
              <BundleHelp maxBytes={maxBytes} />
            </>
          )}
        </>
      )}
      {addressField('demoUrl', labels.demo, labels.demoHint)}
      {addressField('repoUrl', labels.repository, labels.repositoryHint)}
      {item ? (
        <ProjectImageField
          file={draft.image}
          present={item.imageVersion !== null}
          error={errors.image}
          frozen={form.saving}
          onChange={(image) => change({ ...draft, image }, 'image')}
          remove={() => bundles.removeImage(item.id)}
          onRemoved={() => {
            if (draft.image && draft.image === sentImage.current) {
              change({ ...draft, image: null }, 'image')
            }
            sentImage.current = null
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{labels.image.creationHint}</p>
      )}
      <UploadProgress
        state={upload.state}
        onCancel={upload.cancel}
        onCancelGone={() =>
          form.formRef.current?.querySelector<HTMLElement>('[type="submit"]')?.focus()
        }
      />
    </EditSection>
  )
}
