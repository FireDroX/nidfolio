import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import {
  getCvProposal,
  getPreviousCvVersion,
  type CvPendingProposal,
  type CvPreviousVersion,
} from '#api/cv-imports'
import { listPathSteps, type PathStep } from '#api/path-steps'
import { getProfile, type Profile } from '#api/profile'
import { getProjectQuota, listProjects, type Project } from '#api/projects'
import { listSkills, type Skill } from '#api/skills'
import { usePortfolio } from '../portfolio/usePortfolio'

export interface CvCurrentContent {
  profile: Profile
  pathSteps: PathStep[]
  skills: Skill[]
  projects: Project[]
  maxProjects: number | null
}

export interface CvReviewContent {
  pending: CvPendingProposal
  previousVersion: CvPreviousVersion | null
  current: CvCurrentContent
}

export type CvReviewState =
  | { status: 'loading' }
  | { status: 'ready'; review: CvReviewContent }
  | { status: 'error'; error: ApiError }

export function useCvReview() {
  const [state, setState] = useState<CvReviewState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const { reload: reloadPortfolio } = usePortfolio()

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      getCvProposal(signal),
      getPreviousCvVersion(signal),
      getProfile(signal),
      listPathSteps(signal),
      listSkills(signal),
      listProjects(signal),
      getProjectQuota(signal),
      reloadPortfolio(),
    ]).then(
      ([pending, previousVersion, profile, pathSteps, skills, projects, { maxProjects }]) => {
        if (!signal.aborted) {
          const current = { profile, pathSteps, skills, projects, maxProjects }
          setState({ status: 'ready', review: { pending, previousVersion, current } })
        }
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [attempt, reloadPortfolio])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  return { state, reload }
}
