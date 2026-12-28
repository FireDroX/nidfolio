import { useId } from 'react'
import {
  createSkill,
  listSkills,
  removeSkill,
  reorderSkills,
  SKILLS_MAX,
  updateSkill,
} from '#api/skills'
import { ContentPage } from '#components/ContentPage'
import { CollectionList } from '#components/form/CollectionList'
import { NextStep } from '#components/NextStep'
import { SkillForm } from '#components/skills/SkillForm'
import { useCollection } from '#hooks/useCollection'
import { usePageTitle } from '#hooks/usePageTitle'
import { aboutPreviewPage } from '#lib/about-page'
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
    <ContentPage
      title={labels.title}
      intro={labels.intro}
      noticeId={noticeId}
      previewPage={aboutPreviewPage(portfolio)}
      revision={collection.revision}
    >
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
        renderSummary={(skill) => <p className="font-semibold">{skill.name}</p>}
        renderForm={(props) => (
          <SkillForm {...props} collection={collection} saveDescribedBy={saveDescribedBy} />
        )}
        afterFirst={<NextStep />}
      />
    </ContentPage>
  )
}
