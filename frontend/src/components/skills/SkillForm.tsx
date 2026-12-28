import { useId } from 'react'
import {
  SKILL_CATEGORY_MAX,
  SKILL_NAME_MAX,
  SKILLS_MAX,
  type Skill,
  type SkillInput,
} from '#api/skills'
import type { ItemFormProps } from '#components/form/CollectionList'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { Input } from '#components/ui/input'
import { LimitReachedError, type Collection } from '#hooks/useCollection'
import { useEditForm, type FieldErrors } from '#hooks/useEditForm'
import { lengthError } from '#lib/length-error'
import { texts } from '../../texts'

interface SkillFormProps extends ItemFormProps<Skill> {
  collection: Collection<Skill, SkillInput, Partial<SkillInput>>
  saveDescribedBy?: string
}

const BLANK: SkillInput = { category: '', name: '' }

const toDraft = ({ category, name }: SkillInput): SkillInput => ({ category, name })

const isSame = (draft: SkillInput, saved: SkillInput) =>
  draft.category === saved.category && draft.name === saved.name

const collator = new Intl.Collator('fr', { sensitivity: 'base' })

const matches = (first: string, second: string) =>
  collator.compare(first.trim(), second.trim()) === 0

function toPatch(draft: SkillInput, saved: SkillInput) {
  const patch: Partial<SkillInput> = {}
  if (draft.category !== saved.category) {
    patch.category = draft.category
  }
  if (draft.name !== saved.name) {
    patch.name = draft.name
  }
  return patch
}

export function SkillForm({
  item,
  collection,
  saveDescribedBy,
  onSaved,
  onCancel,
  highlighted,
}: SkillFormProps) {
  const categoriesId = useId()
  const labels = texts.skills
  const categories = [...new Set(collection.items.map((skill) => skill.category))]

  const validate = (draft: SkillInput) => {
    const errors: FieldErrors = {}
    const check = (key: keyof SkillInput, max: number, required: string) => {
      const error = draft[key].trim() ? lengthError(draft[key], max) : required
      if (error) {
        errors[key] = error
      }
    }
    check('category', SKILL_CATEGORY_MAX, labels.categoryRequired)
    check('name', SKILL_NAME_MAX, labels.nameRequired)
    const duplicate = collection.items.some(
      (skill) =>
        skill.id !== item?.id &&
        matches(skill.category, draft.category) &&
        matches(skill.name, draft.name),
    )
    if (duplicate) {
      errors.name = labels.duplicate
    }
    return errors
  }

  const form = useEditForm<SkillInput>({
    initial: () => toDraft(item ?? BLANK),
    isSame,
    validate,
    mapServerError: (field, _draft, _saved, status): FieldErrors | undefined => {
      if (field === 'name') {
        return { name: status === 409 ? labels.duplicate : texts.form.refused }
      }
      return field === 'category' ? { category: texts.form.refused } : undefined
    },
    describeFailure: (error) =>
      error instanceof LimitReachedError ? labels.limitReached(SKILLS_MAX) : undefined,
    frozenWhileSaving: true,
    save: async (draft, saved) => {
      const skill = item
        ? await collection.update(item.id, toPatch(draft, saved))
        : await collection.create(draft)
      onSaved(skill)
      return toDraft(skill)
    },
  })
  const { draft, errors, change } = form

  return (
    <EditSection
      title={item ? labels.editHeading(item.name) : labels.newHeading}
      heading={item ? 'h3' : 'h2'}
      saveLabel={item ? texts.collection.save : texts.collection.create}
      saveDescribedBy={saveDescribedBy}
      form={form}
      onCancel={onCancel}
      highlighted={highlighted}
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-4">
        <Field
          label={labels.category}
          limit={{ value: draft.category, max: SKILL_CATEGORY_MAX }}
          hint={labels.categoryHint}
          error={errors.category}
        >
          {(control) => (
            <Input
              {...control}
              aria-required
              autoComplete="off"
              list={categoriesId}
              value={draft.category}
              onChange={(event) =>
                change({ ...draft, category: event.target.value }, 'category', 'name')
              }
            />
          )}
        </Field>
        <Field
          label={labels.name}
          limit={{ value: draft.name, max: SKILL_NAME_MAX }}
          hint={labels.nameHint}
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
      </div>
      <datalist id={categoriesId}>
        {categories.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>
    </EditSection>
  )
}
