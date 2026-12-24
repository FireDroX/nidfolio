import type { Project, ProjectInput, ProjectPatch } from '#api/projects'
import { SwitchField } from '#components/appearance/SwitchField'
import { ProjectLink } from '#components/projects/ProjectLink'
import { Badge } from '#components/ui/badge'
import type { Collection } from '#hooks/useCollection'
import { texts } from '../../texts'

interface ProjectSummaryProps {
  project: Project
  collection: Collection<Project, ProjectInput, ProjectPatch>
}

export function ProjectSummary({ project, collection }: ProjectSummaryProps) {
  const labels = texts.projects
  const { id, name, type, published, featured } = project

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold">{name}</h2>
      {type && <p className="text-sm text-muted-foreground">{labels.types[type]}</p>}
      <p className="flex flex-wrap gap-2">
        <Badge variant={published ? 'default' : 'secondary'}>
          {published ? labels.published : labels.hidden}
        </Badge>
        {featured && <Badge variant="outline">{labels.featured}</Badge>}
      </p>
      <SwitchField
        label={labels.published}
        accessibleName={texts.list.action(labels.published, name)}
        checked={published}
        pending={collection.isPending(id, 'published')}
        onChange={(checked) =>
          collection.toggle(id, { published: checked }, (reason) =>
            labels.publishFailed(name, reason),
          )
        }
      />
      <SwitchField
        label={labels.feature}
        accessibleName={texts.list.action(labels.feature, name)}
        hint={labels.featureHint}
        checked={featured}
        pending={collection.isPending(id, 'featured')}
        onChange={(checked) =>
          collection.toggle(id, { featured: checked }, (reason) =>
            labels.featureFailed(name, reason),
          )
        }
      />
      <ProjectLink project={project} />
    </div>
  )
}
