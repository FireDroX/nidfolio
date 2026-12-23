import { useId } from 'react'
import {
  createSkill,
  listSkills,
  removeSkill,
  reorderSkills,
  SKILLS_MAX,
  updateSkill,
} from '#api/skills'
import { CollectionList } from '#components/form/CollectionList'
import { PublishedNotice } from '#components/PublishedNotice'
import { SkillForm } from '#components/skills/SkillForm'
import { useCollection } from '#hooks/useCollection'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const SKILLS = {
  list: listSkills,
  create: createSkill,
  update: updateSkill,
  remove: removeSkill,
  reorder: reorderSkills,
  max: SKILLS_MAX,
  orderField: 'skills',
}

export function SkillsPage() {
  const { portfolio } = usePortfolio()
  const collection = useCollection(SKILLS)
  const noticeId = useId()
  const saveDescribedBy = portfolio?.status === 'published' ? noticeId : undefined
  const labels = texts.skills
  usePageTitle(labels.title)

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{labels.title}</h1>
      <p className="text-muted-foreground">{labels.intro}</p>
      <PublishedNotice id={noticeId} />
      <CollectionList
        collection={collection}
        labels={{
          add: labels.add,
          max: labels.max(SKILLS_MAX),
          empty: labels.empty,
          example: labels.example,
        }}
        itemName={(skill) => skill.name}
        groupOf={(skill) => skill.category}
        renderSummary={(skill) => <p className="font-medium">{skill.name}</p>}
        renderForm={(props) => (
          <SkillForm {...props} collection={collection} saveDescribedBy={saveDescribedBy} />
        )}
      />
    </div>
  )
}
