import { LOCALES, type Locale } from '#api/profile'
import { Field } from '#components/form/Field'
import { Input } from '#components/ui/input'
import { Textarea } from '#components/ui/textarea'
import { texts } from '../../texts'

interface TranslatedFieldProps {
  label: string
  value: Record<Locale, string>
  max: number
  rows?: number
  defaultLocale: Locale
  requiredLocale?: Locale
  wantedLocale?: Locale
  hints?: Partial<Record<Locale, string>>
  errors: Partial<Record<Locale, string>>
  onChange: (locale: Locale, value: string) => void
}

export function TranslatedField({
  label,
  value,
  max,
  rows,
  defaultLocale,
  requiredLocale,
  wantedLocale,
  hints,
  errors,
  onChange,
}: TranslatedFieldProps) {
  const labels = {
    fr: texts.form.french(label),
    en: defaultLocale === 'fr' ? texts.form.optionalEnglish(label) : texts.form.english(label),
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-x-4 gap-y-2">
        {LOCALES.map((locale) => (
          <Field
            key={locale}
            label={labels[locale]}
            limit={{ value: value[locale], max }}
            hint={hints?.[locale]}
            error={errors[locale]}
            wanted={locale === wantedLocale}
          >
            {(control) => {
              const props = {
                ...control,
                lang: locale,
                value: value[locale],
                'aria-required': locale === requiredLocale || undefined,
              }
              return rows ? (
                <Textarea
                  {...props}
                  rows={rows}
                  onChange={(event) => onChange(locale, event.target.value)}
                />
              ) : (
                <Input {...props} onChange={(event) => onChange(locale, event.target.value)} />
              )
            }}
          </Field>
        ))}
      </div>
    </fieldset>
  )
}
