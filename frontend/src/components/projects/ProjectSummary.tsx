import type { Project } from '#api/projects'
import { SwitchField } from '#components/appearance/SwitchField'
import { BundleSection } from '#components/projects/BundleSection'
import { ProjectLink } from '#components/projects/ProjectLink'
import { ProjectThumbnail } from '#components/projects/ProjectThumbnail'
import { Badge } from '#components/ui/badge'
import type { ProjectBundles } from '#hooks/useProjectBundles'
import { texts } from '../../texts'

interface ProjectSummaryProps {
  project: Project
  bundles: ProjectBundles
}

export function ProjectSummary({ project, bundles }: ProjectSummaryProps) {
  const labels = texts.projects
  const { collection, quota } = bundles
  const { id, name, type, published, featured, imageVersion } = project

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold">{name}</h2>
      {type && <p className="text-sm text-muted-foreground">{labels.types[type]}</p>}
      {imageVersion && <ProjectThumbnail id={id} name={name} version={imageVersion} />}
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
      {quota && (
        <BundleSection project={project} bundles={bundles} maxBytes={quota.maxBundleBytes} />
      )}
      <ProjectLink project={project} />
    </div>
  )
}
