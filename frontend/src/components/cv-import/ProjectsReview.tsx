import type { Ref } from 'react'
import { Link } from 'react-router'
import type { CvProject } from '#api/cv-imports'
import type { Project } from '#api/projects'
import {
  CheckRow,
  Comparison,
  Names,
  Note,
  ReviewBadge,
  Section,
  Translated,
  Value,
} from '#components/cv-import/parts'
import { Field } from '#components/form/Field'
import { Input } from '#components/ui/input'
import type { CvChoices } from '#lib/cv-review'
import { texts } from '../../texts'

interface ProjectsReviewProps {
  current: Project[]
  proposed: CvProject[]
  maxProjects: number | null
  toReview: ReadonlySet<string>
  chosen: number[]
  addresses: CvChoices['addresses']
  errors: Partial<Record<string, string>>
  field: (key: string) => Ref<HTMLInputElement>
  onToggle: (index: number) => void
  onAddress: (index: number, address: string) => void
}

export function ProjectsReview({
  current,
  proposed,
  maxProjects,
  toReview,
  chosen,
  addresses,
  errors,
  field,
  onToggle,
  onAddress,
}: ProjectsReviewProps) {
  const labels = texts.cvImport.review
  const full = maxProjects !== null && current.length + chosen.length >= maxProjects

  return (
    <Section title={texts.layout.projects}>
      {proposed.length === 0 ? (
        <Note>{labels.noProjects}</Note>
      ) : (
        <>
          <Comparison
            current={
              current.length === 0 ? (
                <Note>{labels.none}</Note>
              ) : (
                <ul className="flex flex-col gap-1">
                  {current.map(({ id, name }) => (
                    <li key={id} className="wrap-anywhere">
                      <bdi>{name}</bdi>
                    </li>
                  ))}
                </ul>
              )
            }
            proposed={
              <ul className="flex flex-col gap-3">
                {proposed.map((project, index) => {
                  const { name, description, type, stack, demoUrl, repoUrl } = project
                  const path = `projects.${index}`
                  return (
                    <CheckRow
                      key={index}
                      name={
                        <>
                          <bdi>{name}</bdi>
                          <ReviewBadge flagged={toReview.has(`${path}.name`)} />
                        </>
                      }
                      checked={chosen.includes(index)}
                      disabled={full && !chosen.includes(index)}
                      onToggle={() => onToggle(index)}
                      details={
                        <>
                          {type && <p>{texts.projects.types[type]}</p>}
                          <Translated
                            text={description}
                            path={`${path}.description`}
                            toReview={toReview}
                          />
                          <Names
                            label={texts.projects.stack}
                            names={stack.map((technology, position) => ({
                              name: technology,
                              flagged: toReview.has(`${path}.stack.${position}`),
                            }))}
                          />
                          {demoUrl && <Value label={texts.projects.demo} value={demoUrl} />}
                          {repoUrl && <Value label={texts.projects.repository} value={repoUrl} />}
                        </>
                      }
                    >
                      {demoUrl === null && (
                        <>
                          <Field
                            label={labels.demoAddress(name)}
                            hint={labels.needsAddress}
                            error={errors[`${path}.demoUrl`]}
                          >
                            {(control) => (
                              <Input
                                {...control}
                                ref={field(`${path}.demoUrl`)}
                                type="url"
                                value={addresses[index] ?? ''}
                                onChange={(event) => onAddress(index, event.target.value)}
                              />
                            )}
                          </Field>
                          <Link
                            to="/projects/import"
                            className="flex min-h-11 items-center self-start text-sm text-primary underline underline-offset-4"
                          >
                            {texts.githubImport.title}
                          </Link>
                        </>
                      )}
                    </CheckRow>
                  )
                })}
              </ul>
            }
          />
          <Note>{labels.projectsAdded}</Note>
          {full && <p className="text-sm font-semibold">{labels.projectsFull(maxProjects)}</p>}
        </>
      )}
    </Section>
  )
}
