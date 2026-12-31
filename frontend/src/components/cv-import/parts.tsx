import { Fragment, useId, type ReactNode } from 'react'
import type { CvText } from '#api/cv-imports'
import { LOCALES, type Locale } from '#api/profile'
import { Badge } from '#components/ui/badge'
import { inDefaultLocale } from '#lib/cv-review'
import { texts } from '../../texts'

const labels = texts.cvImport.review

export function ReviewBadge({ flagged }: { flagged: boolean }) {
  return (
    flagged && (
      <>
        {' '}
        <Badge className="border-mark bg-mark text-mark-foreground">{labels.toReview}</Badge>
      </>
    )
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

interface TranslatedProps {
  text: Partial<Record<Locale, string | null>> | null
  path?: string
  toReview?: ReadonlySet<string>
  into?: Locale
}

export function Translated({ text, path, toReview, into }: TranslatedProps) {
  const written = into && text ? inDefaultLocale(text as CvText, into) : text
  return LOCALES.map((locale) => {
    const value = written?.[locale]
    if (!value) {
      return null
    }
    const source = text?.[locale] ? locale : LOCALES.find((other) => text?.[other])
    const flagged = Boolean(toReview?.has(`${path}`) || toReview?.has(`${path}.${source}`))
    return (
      <div key={locale} className="min-w-0">
        <p className="whitespace-pre-line wrap-anywhere">
          <span className="text-muted-foreground">{labels.languages[locale]}{'\u00a0: '}</span>
          <bdi lang={locale}>{value}</bdi>
          <ReviewBadge flagged={flagged} />
        </p>
        {source !== locale && <Note>{labels.copied[locale]}</Note>}
      </div>
    )
  })
}

export function Value({
  label,
  value,
  flagged = false,
}: {
  label: string
  value: string
  flagged?: boolean
}) {
  return (
    <p className="wrap-anywhere">
      <span className="text-muted-foreground">
        {label}
        {'\u00a0: '}
      </span>
      <bdi>{value}</bdi>
      <ReviewBadge flagged={flagged} />
    </p>
  )
}

export function Names({
  label,
  names,
}: {
  label: string
  names: { name: string; flagged?: boolean }[]
}) {
  return (
    names.length > 0 && (
      <p className="wrap-anywhere">
        <span className="text-muted-foreground">
          <bdi>{label}</bdi>
          {'\u00a0: '}
        </span>
        {names.map(({ name, flagged = false }, index) => (
          <Fragment key={index}>
            {index > 0 && ', '}
            <bdi>{name}</bdi>
            <ReviewBadge flagged={flagged} />
          </Fragment>
        ))}
      </p>
    )
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 border-t pt-5">
      <h2 id={headingId}>{title}</h2>
      {children}
    </section>
  )
}

export function Comparison({ current, proposed }: { current: ReactNode; proposed: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {[
        [labels.current, current],
        [labels.proposed, proposed],
      ].map(([title, content], index) => (
        <div key={index} className="flex min-w-0 flex-col gap-2 rounded-md border bg-card p-3">
          <h3 className="text-base">{title}</h3>
          {content}
        </div>
      ))}
    </div>
  )
}

interface ReplaceSectionProps {
  title: string
  proposes: boolean
  checked: boolean
  note?: string
  blocked?: string
  current: ReactNode
  proposed: ReactNode
  onChange: (replace: boolean) => void
}

export function ReplaceSection({
  title,
  proposes,
  checked,
  note,
  blocked,
  current,
  proposed,
  onChange,
}: ReplaceSectionProps) {
  const name = useId()
  const reasonId = useId()

  if (!proposes) {
    return (
      <Section title={title}>
        <Note>{labels.proposesNothing}</Note>
      </Section>
    )
  }

  const options = [
    { replace: false, label: labels.keep },
    { replace: true, label: labels.replace },
  ]

  return (
    <Section title={title}>
      <Comparison current={current} proposed={proposed} />
      {note && <Note>{note}</Note>}
      <fieldset className="flex min-w-0 flex-col gap-1">
        <legend className="sr-only">{title}</legend>
        {options.map((option) => (
          <label key={option.label} className="flex min-h-10 items-center gap-2.5 text-sm">
            <input
              type="radio"
              name={name}
              className="size-5 shrink-0 accent-primary"
              checked={option.replace === (checked && !blocked)}
              disabled={option.replace && Boolean(blocked)}
              aria-describedby={option.replace && blocked ? reasonId : undefined}
              onChange={() => onChange(option.replace)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      {blocked && (
        <p id={reasonId} className="text-sm font-semibold wrap-anywhere text-destructive">
          {blocked}
        </p>
      )}
    </Section>
  )
}

interface CheckRowProps {
  name: ReactNode
  checked: boolean
  disabled: boolean
  details: ReactNode
  children?: ReactNode
  onToggle: () => void
}

export function CheckRow({ name, checked, disabled, details, children, onToggle }: CheckRowProps) {
  const nameId = useId()
  const detailsId = useId()
  return (
    <li className="flex min-w-0 flex-col gap-1 border-b pb-3 last:border-b-0 last:pb-0">
      <label className="flex min-h-11 items-center gap-2.5">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={checked}
          disabled={disabled}
          aria-labelledby={nameId}
          aria-describedby={detailsId}
          onChange={onToggle}
        />
        <span id={nameId} className="min-w-0 font-semibold wrap-anywhere">
          {name}
        </span>
      </label>
      <div id={detailsId} className="flex min-w-0 flex-col gap-1 text-sm">
        {details}
      </div>
      {children}
    </li>
  )
}
