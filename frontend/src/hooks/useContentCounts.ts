import { useCallback, useEffect, useState } from 'react'
import { asApiError, type ApiError } from '#api/client'
import { listPathSteps } from '#api/path-steps'
import { listProjects } from '#api/projects'
import { listSkills } from '#api/skills'
import type { ContentCounts } from '#lib/guide-steps'

export type ContentCountsState =
  | { status: 'loading' }
  | { status: 'ready'; counts: ContentCounts }
  | { status: 'error'; error: ApiError }

export function useContentCounts() {
  const [state, setState] = useState<ContentCountsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([listPathSteps(signal), listSkills(signal), listProjects(signal)]).then(
      ([pathSteps, skills, projects]) => {
        if (!signal.aborted) {
          const counts = {
            pathSteps: pathSteps.length,
            skills: skills.length,
            publishedProjects: projects.filter((project) => project.published).length,
          }
          setState({ status: 'ready', counts })
        }
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setState({ status: 'error', error: asApiError(error) })
        }
      },
    )
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }, [])

  return { state, retry }
}
