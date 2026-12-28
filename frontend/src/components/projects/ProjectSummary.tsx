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
  const { id, name, type, playable, published, featured, imageVersion } = project
  const link = <ProjectLink project={project} />

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        <ProjectThumbnail id={id} name={name} version={imageVersion}>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-lg">{name}</h2>
            <p className="text-sm text-muted-foreground">
              {type && (
                <>
                  <span>{labels.types[type]}</span> <span aria-hidden>·</span>{' '}
                </>
              )}
              <span>{playable ? labels.playable : labels.linkOnly}</span>
            </p>
            <p className="flex flex-wrap gap-1.5">
              <Badge variant={published ? 'default' : 'outline'}>
                {published ? labels.published : labels.hidden}
              </Badge>
              {featured && <Badge variant="outline">{labels.featured}</Badge>}
            </p>
          </div>
        </ProjectThumbnail>
      </div>
      <div className="flex flex-wrap items-start gap-x-6">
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
      </div>
      {quota ? (
        <BundleSection project={project} bundles={bundles} maxBytes={quota.maxBundleBytes}>
          {link}
        </BundleSection>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{link}</div>
      )}
    </div>
  )
}
