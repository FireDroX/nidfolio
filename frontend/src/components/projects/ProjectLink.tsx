import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { createPreview } from '#api/appearance'
import { asApiError } from '#api/client'
import type { Project } from '#api/projects'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { apiErrorText } from '#lib/api-error-text'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

export function ProjectLink({ project }: { project: Project }) {
  const { portfolio, reload } = usePortfolio()
  const [failure, setFailure] = useState<string>()
  const [opening, setOpening] = useState(false)
  const sending = useRef(false)
  const labels = texts.projects.link

  const openPreview = async () => {
    if (sending.current) {
      return
    }
    setFailure(undefined)
    const tab = window.open('', '_blank')
    if (!tab) {
      setFailure(labels.blocked)
      return
    }
    tab.opener = null
    sending.current = true
    setOpening(true)
    try {
      const { url } = await createPreview()
      tab.location.replace(`${url}/projects/${project.slug}`)
    } catch (error) {
      tab.close()
      const apiError = asApiError(error)
      setFailure(labels.failed(apiErrorText(apiError)))
      if (apiError.status === 404) {
        reload().catch(() => undefined)
      }
    } finally {
      sending.current = false
      setOpening(false)
    }
  }

  const page = () => {
    if (portfolio?.status === 'suspended') {
      return <p className="text-sm text-muted-foreground">{labels.suspended}</p>
    }
    if (!project.published) {
      return <p className="text-sm text-muted-foreground">{labels.hidden}</p>
    }
    if (portfolio?.config.pages?.projects === false) {
      return (
        <p className="text-sm text-muted-foreground">
          {labels.pageHidden}{' '}
          <Link to="/appearance" className="font-medium text-foreground underline">
            {labels.appearance}
          </Link>
        </p>
      )
    }
    if (portfolio?.status === 'published') {
      return (
        <a
          href={project.url}
          target="_blank"
          rel="noreferrer"
          aria-label={texts.list.action(labels.newTab(labels.open), project.name)}
          className="inline-flex h-10 items-center text-sm font-medium underline"
        >
          {labels.open}
        </a>
      )
    }
    return (
      <Button
        type="button"
        variant="outline"
        className="h-10 aria-disabled:opacity-50"
        aria-label={texts.list.action(labels.preview, project.name)}
        aria-disabled={opening}
        onClick={openPreview}
      >
        {labels.preview}
      </Button>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {page()}
      {failure && <Alert variant="destructive">{failure}</Alert>}
    </div>
  )
}
