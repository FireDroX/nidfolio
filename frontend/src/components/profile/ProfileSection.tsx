import { LOCALES, updateProfile, type Locale, type Profile, type ProfilePatch } from '#api/profile'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { TranslatedField } from '#components/form/TranslatedField'
import { NextStep } from '#components/NextStep'
import { Input } from '#components/ui/input'
import { useEditForm, type FieldErrors } from '#hooks/useEditForm'
import { hasOwnHeadline } from '#lib/guide-steps'
import { lengthError } from '#lib/length-error'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

const PLAIN_MAX = { displayName: 80, location: 80, contactEmail: 254 }
const TRANSLATED_MAX = { headline: 160, bio: 600, about: 5000 }

type PlainField = keyof typeof PLAIN_MAX
type TranslatedName = keyof typeof TRANSLATED_MAX
type Draft = Record<PlainField, string> & Record<TranslatedName, Record<Locale, string>>

const PLAIN = Object.keys(PLAIN_MAX) as PlainField[]
const TRANSLATED = Object.keys(TRANSLATED_MAX) as TranslatedName[]

function toDraft(profile: Profile): Draft {
  const translated = (field: TranslatedName) => ({
    fr: profile[field].fr ?? '',
    en: profile[field].en ?? '',
  })
  return {
    displayName: profile.displayName,
    location: profile.location ?? '',
    contactEmail: profile.contactEmail ?? '',
    headline: translated('headline'),
    bio: translated('bio'),
    about: translated('about'),
  }
}

const blankToNull = (value: string) => (value.trim() ? value : null)

const changedLocales = (draft: Draft, saved: Draft, field: TranslatedName) =>
  LOCALES.filter((locale) => draft[field][locale] !== saved[field][locale])

function isSame(draft: Draft, saved: Draft) {
  return (
    PLAIN.every((field) => draft[field] === saved[field]) &&
    TRANSLATED.every((field) => changedLocales(draft, saved, field).length === 0)
  )
}

function toPatch(draft: Draft, saved: Draft): ProfilePatch {
  const patch: ProfilePatch = {}
  if (draft.displayName !== saved.displayName) {
    patch.displayName = draft.displayName
  }
  for (const field of ['location', 'contactEmail'] as const) {
    if (draft[field] !== saved[field]) {
      patch[field] = blankToNull(draft[field])
    }
  }
  for (const field of TRANSLATED) {
    const locales = changedLocales(draft, saved, field)
    if (locales.length > 0) {
      patch[field] = Object.fromEntries(
        locales.map((locale) => [locale, blankToNull(draft[field][locale])]),
      )
    }
  }
  return patch
}

function validate(draft: Draft, defaultLocale: Locale) {
  const errors: FieldErrors = {}
  const check = (key: string, value: string, max: number) => {
    const error = lengthError(value, max)
    if (error) {
      errors[key] = error
    }
  }
  for (const field of PLAIN) {
    check(field, draft[field], PLAIN_MAX[field])
  }
  for (const field of TRANSLATED) {
    for (const locale of LOCALES) {
      check(`${field}.${locale}`, draft[field][locale], TRANSLATED_MAX[field])
    }
  }
  if (!draft.displayName.trim()) {
    errors.displayName = texts.profile.identity.displayNameRequired
  }
  if (!draft.headline[defaultLocale].trim()) {
    errors[`headline.${defaultLocale}`] = texts.profile.identity.headlineRequired
  }
  return errors
}

function mapServerError(field: string, draft: Draft, saved: Draft): FieldErrors | undefined {
  if (field === 'contactEmail') {
    return { contactEmail: texts.profile.identity.contactEmailRefused }
  }
  if (PLAIN.includes(field as PlainField)) {
    return { [field]: texts.form.refused }
  }
  const translated = TRANSLATED.find((name) => name === field)
  if (!translated) {
    return undefined
  }
  const locales = changedLocales(draft, saved, translated)
  return locales.length > 0
    ? Object.fromEntries(locales.map((locale) => [`${field}.${locale}`, texts.form.refused]))
    : undefined
}

export function ProfileSection({
  profile,
  saveDescribedBy,
  onSaved,
}: {
  profile: Profile
  saveDescribedBy?: string
  onSaved: () => void
}) {
  const { portfolio, setPortfolio } = usePortfolio()
  const { defaultLocale } = profile
  const labels = texts.profile.identity

  const form = useEditForm<Draft>({
    initial: () => toDraft(profile),
    isSame,
    validate: (draft) => validate(draft, defaultLocale),
    mapServerError,
    save: async (draft, saved) => {
      const updated = await updateProfile(toPatch(draft, saved))
      onSaved()
      if (portfolio) {
        setPortfolio({
          ...portfolio,
          displayName: updated.displayName,
          headline: Object.fromEntries(
            Object.entries(updated.headline).filter(([, text]) => text !== null),
          ) as Record<string, string>,
          defaultLocale: updated.defaultLocale,
        })
      }
      return toDraft(updated)
    },
  })
  const { draft, errors, change } = form

  const plain = (field: PlainField) => ({
    name: field,
    value: draft[field],
    onChange: (event: { target: { value: string } }) =>
      change({ ...draft, [field]: event.target.value }, field),
  })

  const translated = (field: TranslatedName) => ({
    value: draft[field],
    max: TRANSLATED_MAX[field],
    defaultLocale,
    errors: { fr: errors[`${field}.fr`], en: errors[`${field}.en`] },
    onChange: (locale: Locale, value: string) =>
      change({ ...draft, [field]: { ...draft[field], [locale]: value } }, `${field}.${locale}`),
  })

  const hints = (hint: string) => ({
    [defaultLocale]: hint,
    ...(defaultLocale === 'fr' && { en: labels.englishFallback }),
  })
  const ownHeadline = !portfolio || hasOwnHeadline(portfolio)
  const headlineHint = ownHeadline ? labels.headlineHint : labels.headlineWanted

  return (
    <div className="flex flex-col gap-4">
      <EditSection
        title={labels.heading}
        saveLabel={labels.save}
        saveDescribedBy={saveDescribedBy}
        highlighted={!ownHeadline}
        form={form}
      >
        <Field
          label={labels.displayName}
          limit={{ value: draft.displayName, max: PLAIN_MAX.displayName }}
          hint={labels.required}
          error={errors.displayName}
        >
          {(control) => (
            <Input {...control} {...plain('displayName')} aria-required autoComplete="name" />
          )}
        </Field>
        <TranslatedField
          {...translated('headline')}
          label={labels.headline}
          requiredLocale={defaultLocale}
          wantedLocale={ownHeadline ? undefined : defaultLocale}
          hints={{
            [defaultLocale]: headlineHint,
            ...(defaultLocale === 'fr' && { en: labels.noEnglishHeadline }),
          }}
        />
        <TranslatedField
          {...translated('bio')}
          label={labels.bio}
          rows={3}
          hints={hints(labels.bioHint)}
        />
        <TranslatedField
          {...translated('about')}
          label={labels.about}
          rows={8}
          hints={hints(labels.aboutHint)}
        />
        <Field
          label={labels.location}
          limit={{ value: draft.location, max: PLAIN_MAX.location }}
          hint={labels.locationHint}
          error={errors.location}
        >
          {(control) => <Input {...control} {...plain('location')} />}
        </Field>
        <Field
          label={labels.contactEmail}
          limit={{ value: draft.contactEmail, max: PLAIN_MAX.contactEmail }}
          hint={labels.contactEmailHint}
          error={errors.contactEmail}
        >
          {(control) => (
            <Input {...control} {...plain('contactEmail')} type="email" autoComplete="email" />
          )}
        </Field>
      </EditSection>
      {form.outcome === 'saved' && ownHeadline && <NextStep highlighted />}
    </div>
  )
}
