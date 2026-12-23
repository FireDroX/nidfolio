import { LINK_KINDS, saveLinks, type LinkKind, type Profile, type ProfileLink } from '#api/profile'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { OrderableList } from '#components/form/OrderableList'
import { Input } from '#components/ui/input'
import { NativeSelect } from '#components/ui/native-select'
import { useEditForm, type FieldErrors } from '#hooks/useEditForm'
import { lengthError } from '#lib/length-error'
import { texts } from '../../texts'

const LINKS_MAX = 10
const LABEL_MAX = 60
const URL_MAX = 500

type Row = ProfileLink & { id: string }

let lastId = 0
const newId = () => `link-${++lastId}`

function isSame(draft: Row[], saved: Row[]) {
  return (
    draft.length === saved.length &&
    draft.every(
      ({ kind, label, url }, index) =>
        kind === saved[index].kind && label === saved[index].label && url === saved[index].url,
    )
  )
}

function addressError(address: string) {
  const errors = texts.profile.links.addressErrors
  if (!address.trim()) {
    return errors.empty
  }
  let parsed: URL
  try {
    parsed = new URL(address)
  } catch {
    return errors.incomplete
  }
  if (parsed.protocol !== 'https:') {
    return errors.insecure
  }
  if (parsed.username || parsed.password) {
    return errors.credentials
  }
  return parsed.href.length > URL_MAX ? errors.encodedTooLong(URL_MAX) : undefined
}

function validate(rows: Row[]) {
  const errors: FieldErrors = {}
  for (const { id, label, url } of rows) {
    const labelProblem = label.trim()
      ? lengthError(label, LABEL_MAX)
      : texts.profile.links.labelRequired
    const urlProblem = lengthError(url, URL_MAX) ?? addressError(url)
    if (labelProblem) {
      errors[`${id}.label`] = labelProblem
    }
    if (urlProblem) {
      errors[`${id}.url`] = urlProblem
    }
  }
  return errors
}

export function LinksSection({
  profile,
  saveDescribedBy,
}: {
  profile: Profile
  saveDescribedBy?: string
}) {
  const labels = texts.profile.links

  const form = useEditForm<Row[]>({
    initial: () => profile.links.map((link) => ({ ...link, id: newId() })),
    isSame,
    validate,
    save: async (rows) => {
      const { links } = await saveLinks(rows.map(({ kind, label, url }) => ({ kind, label, url })))
      return links.map((link, index) => ({ ...link, id: rows[index]?.id ?? newId() }))
    },
    mapServerError: (field) => (field === 'links' ? { links: labels.refused } : undefined),
  })
  const { draft, errors, change } = form

  const update = (row: Row, key: 'kind' | 'label' | 'url', value: string) =>
    change(
      draft.map((other) => (other.id === row.id ? { ...row, [key]: value } : other)),
      `${row.id}.${key}`,
      'links',
    )

  return (
    <EditSection
      title={labels.heading}
      saveLabel={labels.save}
      saveDescribedBy={saveDescribedBy}
      form={form}
    >
      {errors.links && (
        <p data-invalid tabIndex={-1} className="text-sm text-destructive">
          {errors.links}
        </p>
      )}
      <OrderableList
        items={draft}
        max={LINKS_MAX}
        addLabel={labels.add}
        maxNotice={labels.max(LINKS_MAX)}
        itemName={(row) => row.label}
        fallbackName={labels.position}
        createItem={(): Row => ({ id: newId(), kind: 'website', label: '', url: '' })}
        onChange={(rows) => change(rows, 'links')}
        renderItem={(row, position) => (
          <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="sr-only">{labels.legend(position)}</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={labels.kind}>
                {(control) => (
                  <NativeSelect
                    {...control}
                    value={row.kind}
                    onChange={(event) => update(row, 'kind', event.target.value as LinkKind)}
                  >
                    {LINK_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {labels.kinds[kind]}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <Field
                label={labels.label}
                limit={{ value: row.label, max: LABEL_MAX }}
                error={errors[`${row.id}.label`]}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={row.label}
                    onChange={(event) => update(row, 'label', event.target.value)}
                  />
                )}
              </Field>
            </div>
            <Field
              label={labels.address}
              limit={{ value: row.url, max: URL_MAX }}
              hint={labels.addressHint}
              error={errors[`${row.id}.url`]}
            >
              {(control) => (
                <Input
                  {...control}
                  type="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={row.url}
                  onChange={(event) => update(row, 'url', event.target.value)}
                />
              )}
            </Field>
          </fieldset>
        )}
      />
    </EditSection>
  )
}
