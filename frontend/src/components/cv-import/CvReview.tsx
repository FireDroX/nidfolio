import type { CvImportChoices, CvProposal } from '#api/cv-imports'
import { LinksReview } from '#components/cv-import/LinksReview'
import { PathReview } from '#components/cv-import/PathReview'
import { ProfileReview } from '#components/cv-import/ProfileReview'
import { ProjectsReview } from '#components/cv-import/ProjectsReview'
import { Note, ReviewBadge } from '#components/cv-import/parts'
import { SkillsReview } from '#components/cv-import/SkillsReview'
import { Alert, alertVariants } from '#components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '#components/ui/alert-dialog'
import { Button } from '#components/ui/button'
import { Moment } from '#components/admin/Moment'
import { useCvApply } from '#hooks/useCvApply'
import type { CvCurrentContent } from '#hooks/useCvReview'
import { proposedSections } from '#lib/cv-review'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

const labels = texts.cvImport.review

function Actions({ request }: { request: CvImportChoices }) {
  const { replace = [], links, projects } = request
  const actions = [
    ...replace.map((section) => labels.actions[section]),
    ...(links ? [labels.actions.links(links.length)] : []),
    ...(projects ? [labels.actions.projects(projects.length)] : []),
  ]
  return actions.length === 0 ? (
    <Note>{labels.nothing}</Note>
  ) : (
    <ul aria-label={labels.choice} className="list-disc pl-5 text-sm font-semibold">
      {actions.map((action) => (
        <li key={action}>{action}</li>
      ))}
    </ul>
  )
}

interface CvReviewProps {
  proposal: CvProposal
  expiresAt: string
  current: CvCurrentContent
  onApplied: () => void
  onGone: () => void
}

export function CvReview({ proposal, expiresAt, current, onApplied, onGone }: CvReviewProps) {
  const { portfolio } = usePortfolio()
  const published = portfolio?.status === 'published'
  const form = useCvApply({ proposal, expiresAt, confirm: published, onApplied, onGone })
  const proposes = proposedSections(proposal)
  const toReview = new Set(proposal.toReview)
  const { choices, errors } = form

  return (
    <form noValidate onSubmit={form.submit} className="flex min-w-0 flex-col gap-6">
      <div className={alertVariants()}>
        <p className="font-semibold">{labels.warning}</p>
        <p>
          {labels.keptUntil} <Moment date={expiresAt} />.
        </p>
        {toReview.has('next') && (
          <p>
            {labels.seeksSomething}
            <ReviewBadge flagged />
          </p>
        )}
      </div>
      <ProfileReview
        current={current.profile}
        proposed={proposal.profile}
        proposes={proposes.profile}
        toReview={toReview}
        checked={choices.replace.profile}
        onChange={(value) => form.replace('profile', value)}
      />
      <LinksReview
        current={current.profile.links}
        proposed={proposal.links}
        toReview={toReview}
        chosen={choices.links}
        onToggle={(index) => form.toggle('links', index)}
      />
      <PathReview
        current={current.pathSteps}
        proposal={proposal}
        defaultLocale={current.profile.defaultLocale}
        proposes={proposes.path}
        toReview={toReview}
        checked={choices.replace.path}
        places={choices.places}
        errors={errors}
        field={form.field}
        onChange={(value) => form.replace('path', value)}
        onPlace={(index, place) => form.type('places', index, place)}
      />
      <SkillsReview
        current={current.skills}
        proposed={proposal.skills}
        proposes={proposes.skills}
        toReview={toReview}
        checked={choices.replace.skills}
        onChange={(value) => form.replace('skills', value)}
      />
      <ProjectsReview
        current={current.projects}
        proposed={proposal.projects}
        maxProjects={current.maxProjects}
        toReview={toReview}
        chosen={choices.projects}
        addresses={choices.addresses}
        errors={errors}
        field={form.field}
        onToggle={(index) => form.toggle('projects', index)}
        onAddress={(index, address) => form.type('addresses', index, address)}
      />
      <div className="flex min-w-0 flex-col items-start gap-3 border-t pt-5">
        <Actions request={form.request} />
        {form.failure && (
          <Alert ref={form.alertTarget} tabIndex={-1} variant="destructive">
            {form.failure}
          </Alert>
        )}
        <p role="status" className="text-sm empty:sr-only">
          {form.applying && labels.applying}
        </p>
        <Button
          ref={form.buttonTarget}
          type="submit"
          variant="mark"
          aria-disabled={form.applying}
        >
          {labels.apply}
        </Button>
      </div>
      <AlertDialog open={form.confirming} onOpenChange={(open) => !open && form.cancel()}>
        <AlertDialogContent onCloseAutoFocus={form.focusAfterDialog}>
          <AlertDialogTitle>{labels.confirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {labels.siteChanges} <span className="break-all">{portfolio?.url}</span>
          </AlertDialogDescription>
          <Actions request={form.request} />
          <p role="status" className="text-sm text-muted-foreground empty:sr-only">
            {form.applying && labels.applying}
          </p>
          <div className="flex flex-wrap justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button type="button" variant="outline" aria-disabled={form.applying}>
                {labels.cancel}
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              variant="mark"
              aria-disabled={form.applying}
              onClick={() => void form.send()}
            >
              {labels.apply}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}
