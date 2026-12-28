import { useEffect, useRef } from 'react'
import { alertVariants } from '#components/ui/alert'
import { Button } from '#components/ui/button'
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
      <Button asChild variant="link" className="self-start">
        <a href={target.address}>{texts.back}</a>
      </Button>
    </>
  )
}
