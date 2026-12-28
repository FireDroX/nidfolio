import type { Ref } from 'react'
import type { Portfolio } from '#api/portfolio'
import { HomeTitle } from '#components/home/HomeTitle'
import { ViewsSection } from '#components/home/ViewsSection'
import { SuspensionReason } from '#components/publication/SuspensionReason'
import { texts } from '../../texts'

interface SuspendedProps {
  portfolio: Portfolio
  titleRef: Ref<HTMLHeadingElement>
}

export function Suspended({ portfolio, titleRef }: SuspendedProps) {
  const labels = texts.home.suspended

  return (
    <div className="flex flex-col gap-3">
      <HomeTitle ref={titleRef}>{labels.heading}</HomeTitle>
      <p>{labels.explanation}</p>
      <SuspensionReason reason={portfolio.suspensionReason} />
      <ViewsSection portfolio={portfolio} />
    </div>
  )
}
