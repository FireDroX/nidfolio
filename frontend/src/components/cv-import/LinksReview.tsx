import { LINKS_MAX, type ProfileLink } from '#api/profile'
import { CheckRow, Comparison, Note, ReviewBadge, Section } from '#components/cv-import/parts'
import { texts } from '../../texts'

interface LinksReviewProps {
  current: ProfileLink[]
  proposed: ProfileLink[]
  toReview: ReadonlySet<string>
  chosen: number[]
  onToggle: (index: number) => void
}

export function LinksReview({ current, proposed, toReview, chosen, onToggle }: LinksReviewProps) {
  const labels = texts.cvImport.review
  const present = new Set(current.map(({ url }) => url))
  const full = current.length + chosen.length >= LINKS_MAX
  const address = (url: string) => (
    <bdi dir="ltr" className="wrap-anywhere">
      {url}
    </bdi>
  )

  return (
    <Section title={texts.profile.links.heading}>
      {proposed.length === 0 ? (
        <Note>{labels.noLinks}</Note>
      ) : (
        <>
          <Comparison
            current={
              current.length === 0 ? (
                <Note>{labels.none}</Note>
              ) : (
                <ul className="flex flex-col gap-2">
                  {current.map(({ label, url }, index) => (
                    <li key={index} className="wrap-anywhere">
                      <bdi>{label}</bdi>
                      <br />
                      {address(url)}
                    </li>
                  ))}
                </ul>
              )
            }
            proposed={
              <ul className="flex flex-col gap-3">
                {proposed.map(({ kind, label, url }, index) => (
                  <CheckRow
                    key={index}
                    name={<bdi>{label}</bdi>}
                    checked={chosen.includes(index)}
                    disabled={present.has(url) || (full && !chosen.includes(index))}
                    onToggle={() => onToggle(index)}
                    details={
                      <>
                        <p>{texts.profile.links.kinds[kind]}</p>
                        <p>
                          {address(url)}
                          <ReviewBadge flagged={toReview.has(`links.${index}.url`)} />
                        </p>
                        {present.has(url) && <Note>{labels.linkPresent}</Note>}
                      </>
                    }
                  />
                ))}
              </ul>
            }
          />
          <Note>{labels.linksAdded}</Note>
          {full && <p className="text-sm font-semibold">{labels.linksFull(LINKS_MAX)}</p>}
        </>
      )}
    </Section>
  )
}
