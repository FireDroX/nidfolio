import type { ReactNode } from 'react'
import { SitePreview } from '#components/preview/SitePreview'
import { PublishedNotice } from '#components/PublishedNotice'
import { useNarrow } from '#hooks/useViewport'

interface ContentPageProps {
  title: string
  intro: string
  noticeId: string
  previewPage?: string
  revision: number
  children: ReactNode
}

export function ContentPage({
  title,
  intro,
  noticeId,
  previewPage = '',
  revision,
  children,
}: ContentPageProps) {
  const narrow = useNarrow()
  const preview = (
    <SitePreview defaultDevice="mobile" collapsible page={previewPage} revision={revision} />
  )

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(320px,4fr)] lg:items-start lg:gap-10">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-3">
          <h1>{title}</h1>
          <p className="max-w-[46ch] text-muted-foreground">{intro}</p>
        </div>
        <PublishedNotice id={noticeId} />
        {narrow && preview}
        {children}
      </div>
      {!narrow && <div className="min-w-0 lg:sticky lg:top-6">{preview}</div>}
    </div>
  )
}
