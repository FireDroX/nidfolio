import { useEffect, useRef } from 'react'
import type { ReportTarget } from '../../report/target'
import type { ReportTexts } from '../../report/texts'

export function ReportSent({ target, texts }: { target: ReportTarget; texts: ReportTexts }) {
  const message = useRef<HTMLParagraphElement>(null)

  useEffect(() => message.current?.focus(), [])

  return (
    <>
      <p ref={message} tabIndex={-1} className="rounded-lg border bg-card p-3">
        {texts.sent}
      </p>
      <a
        href={target.address}
        className="inline-flex h-10 items-center self-start text-sm underline underline-offset-4"
      >
        {texts.back}
      </a>
    </>
  )
}
