import { cn } from '#lib/utils'
import { LEGAL_PAGES, legalAddress } from '../config'
import { texts } from '../texts'

export function LegalLinks({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-wrap text-muted-foreground',
        compact ? 'gap-x-3 px-2.5 pt-2 text-xs' : 'justify-center gap-x-4 text-sm',
      )}
    >
      {LEGAL_PAGES.map((page) => (
        <a
          key={page}
          href={legalAddress(page)}
          target="_blank"
          rel="noreferrer"
          aria-label={texts.legal.newTab(texts.legal.pages[page])}
          className={cn(
            'inline-flex items-center underline-offset-4 hover:underline',
            compact ? 'min-h-6' : 'h-10',
          )}
        >
          {texts.legal.pages[page]}
        </a>
      ))}
    </div>
  )
}
