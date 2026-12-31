import type { CvProfile } from '#api/cv-imports'
import type { Profile } from '#api/profile'
import { Note, ReplaceSection, Translated, Value } from '#components/cv-import/parts'
import { erasedLocales, inDefaultLocale } from '#lib/cv-review'
import { texts } from '../../texts'

const TRANSLATED = ['headline', 'bio', 'about'] as const

interface ProfileReviewProps {
  current: Profile
  proposed: CvProfile
  proposes: boolean
  toReview: ReadonlySet<string>
  checked: boolean
  onChange: (replace: boolean) => void
}

export function ProfileReview({ current, proposed, toReview, ...choice }: ProfileReviewProps) {
  const labels = texts.cvImport.review
  const fields = texts.profile.identity

  return (
    <ReplaceSection
      {...choice}
      title={texts.layout.profile}
      current={
        <>
          {TRANSLATED.map((field) => (
            <div key={field}>
              <h4 className="font-semibold">{fields[field]}</h4>
              <Translated text={current[field]} />
              {!Object.values(current[field]).some(Boolean) && <Note>{labels.none}</Note>}
            </div>
          ))}
          <div>
            <h4 className="font-semibold">{fields.location}</h4>
            <p className="wrap-anywhere">
              {current.location ? <bdi>{current.location}</bdi> : labels.none}
            </p>
          </div>
        </>
      }
      proposed={
        <>
          {TRANSLATED.map((field) => {
            const text = proposed[field]
            const into = field === 'headline' ? current.defaultLocale : undefined
            return (
              <div key={field}>
                <h4 className="font-semibold">{fields[field]}</h4>
                {text ? (
                  <>
                    <Translated
                      text={text}
                      path={`profile.${field}`}
                      toReview={toReview}
                      into={into}
                    />
                    {erasedLocales(
                      current[field],
                      into ? inDefaultLocale(text, into) : text,
                    ).map((locale) => (
                      <p key={locale} className="text-sm font-semibold text-destructive">
                        {labels.erased[locale]}
                      </p>
                    ))}
                  </>
                ) : (
                  <Note>{labels.keptValue}</Note>
                )}
              </div>
            )
          })}
          {proposed.location ? (
            <Value
              label={fields.location}
              value={proposed.location}
              flagged={toReview.has('profile.location')}
            />
          ) : (
            <div>
              <h4 className="font-semibold">{fields.location}</h4>
              <Note>{labels.keptValue}</Note>
            </div>
          )}
        </>
      }
    />
  )
}
