import { LEGAL_PAGES, legalAddress } from '../config'
import { texts } from '../texts'

export function LegalLinks() {
  return (
    <div className="flex flex-wrap justify-center gap-x-4 text-sm text-muted-foreground">
      {LEGAL_PAGES.map((page) => (
        <a
          key={page}
          href={legalAddress(page)}
          target="_blank"
          rel="noreferrer"
          aria-label={texts.legal.newTab(texts.legal.pages[page])}
          className="inline-flex h-10 items-center underline-offset-4 hover:underline"
        >
          {texts.legal.pages[page]}
        </a>
      ))}
    </div>
  )
}
