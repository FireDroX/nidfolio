import type { Skill, SkillInput } from '#api/skills'
import { Names, Note, ReplaceSection } from '#components/cv-import/parts'
import { texts } from '../../texts'

function byCategory(skills: SkillInput[], flagged: (index: number) => boolean) {
  const categories = new Map<string, { name: string; flagged: boolean }[]>()
  skills.forEach(({ category, name }, index) => {
    const names = categories.get(category) ?? []
    categories.set(category, [...names, { name, flagged: flagged(index) }])
  })
  return [...categories].map(([category, names]) => (
    <Names key={category} label={category} names={names} />
  ))
}

interface SkillsReviewProps {
  current: Skill[]
  proposed: SkillInput[]
  proposes: boolean
  toReview: ReadonlySet<string>
  checked: boolean
  onChange: (replace: boolean) => void
}

export function SkillsReview({ current, proposed, toReview, ...choice }: SkillsReviewProps) {
  const labels = texts.cvImport.review
  return (
    <ReplaceSection
      {...choice}
      title={texts.layout.skills}
      note={labels.skillsReplaces}
      current={
        current.length === 0 ? (
          <Note>{labels.none}</Note>
        ) : (
          byCategory(current, () => false)
        )
      }
      proposed={byCategory(proposed, (index) => toReview.has(`skills.${index}.name`))}
    />
  )
}
