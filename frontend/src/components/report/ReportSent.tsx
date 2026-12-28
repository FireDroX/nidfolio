import { useEffect, useRef } from 'react'
import { alertVariants } from '#components/ui/alert'
import type { ReportTarget } from '../../report/target'
import type { ReportTexts } from '../../report/texts'

export function ReportSent({ target, texts }: { target: ReportTarget; texts: ReportTexts }) {
  const message = useRef<HTMLParagraphElement>(null)

  useEffect(() => message.current?.focus(), [])

  return (
    <>
      <p ref={message} tabIndex={-1} className={alertVariants()}>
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
