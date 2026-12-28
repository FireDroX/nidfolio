import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { AppearanceSettings } from '#api/appearance'
import type { Portfolio } from '#api/portfolio'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePreview } from '#hooks/usePreview'
import { useViewport } from '#hooks/useViewport'
import { apiErrorText } from '#lib/api-error-text'
import { findInvalidColors } from '#lib/appearance-config'
import { displayAddress } from '#lib/display-address'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

const DEVICES = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
}

type Device = keyof typeof DEVICES

const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads'

const NARROW_BELOW = 760
const NOTE_ACTION = 'inline-flex min-h-6 cursor-pointer items-center underline underline-offset-3'

function useElementWidth(mounted: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    if (!ref.current) {
      return
    }
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [mounted])

  return { ref, width }
}

interface SitePreviewProps {
  settings?: AppearanceSettings
  defaultDevice?: Device
  page?: string
  follows?: 'saved' | 'unsaved'
  collapsible?: boolean
  revision?: number
}

interface PreviewProps extends SitePreviewProps {
  portfolio: Portfolio
  onNotFound: () => Promise<unknown>
}

function Preview({
  portfolio,
  onNotFound,
  settings = { template: portfolio.template.slug, config: portfolio.config },
  defaultDevice = 'desktop',
  page = '',
  follows = 'saved',
  collapsible = false,
  revision = 0,
}: PreviewProps) {
  const headingId = useId()
  const contentId = useId()
  const narrow = useViewport(() => window.innerWidth < NARROW_BELOW)
  const maxHeight = useViewport(() => Math.max(420, window.innerHeight - 190))
  const [chosen, setChosen] = useState<Device>()
  const [open, setOpen] = useState(false)
  const suspended = portfolio.status === 'suspended'
  const toggled = collapsible && narrow && !suspended
  const shown = !toggled || open
  const valid = findInvalidColors(settings.config).length === 0
  const { status, url, error, reload } = usePreview(settings, {
    enabled: shown && !suspended,
    valid,
    onNotFound,
  })
  const { ref, width } = useElementWidth(shown && !suspended)
  const device = chosen ?? (narrow ? 'mobile' : defaultDevice)
  const size = DEVICES[device]
  const scale = Math.min(1, width > 0 ? (width - 2) / size.width : 1, maxHeight / size.height)
  const labels = texts.preview

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {toggled && (
        <Button
          type="button"
          className="w-full"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
        >
          {open ? labels.hide : labels.show}
        </Button>
      )}
      <div id={contentId}>
        {shown && (
          <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id={headingId} className="text-base">
                {labels.heading}
              </h2>
              {!suspended && (
                <div
                  role="group"
                  aria-label={labels.widths}
                  className="flex rounded-md border border-input"
                >
                  {(Object.keys(DEVICES) as Device[]).map((name) => (
                    <Button
                      key={name}
                      type="button"
                      className="min-h-10 rounded-none border-0 px-3.5 text-sm font-medium first:rounded-l-[5px] last:rounded-r-[5px]"
                      aria-pressed={device === name}
                      onClick={() => setChosen(name)}
                    >
                      {labels.devices[name]}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            {suspended ? (
              <p>{labels.suspended}</p>
            ) : (
              <>
                <p role="status" className="min-h-5 text-sm text-muted-foreground">
                  {!valid ? labels.paused : status === 'loading' && labels.updating}
                </p>
                {status === 'expired' && <Alert>{labels.expired}</Alert>}
                {status === 'error' && error && (
                  <Alert variant="destructive">{`${labels.failed} ${apiErrorText(error)}`}</Alert>
                )}
                <div ref={ref} className="w-full min-w-0">
                  <div
                    className="mx-auto max-w-full overflow-hidden rounded-lg border bg-card shadow-[0_18px_40px_-24px_rgb(15_20_30/35%)]"
                    style={{ width: size.width * scale + 2 }}
                  >
                    <p className="border-b px-2.5 py-2">
                      <span className="block truncate rounded-full bg-background px-3 py-0.5 text-xs text-muted-foreground">
                        {displayAddress(portfolio.url)}
                        {page}
                      </span>
                    </p>
                    <div
                      className="relative overflow-hidden"
                      style={{ height: size.height * scale }}
                    >
                      {url && (
                        <iframe
                          key={`${revision}:${url}`}
                          src={`${url}${page}`}
                          title={labels.frame}
                          sandbox={SANDBOX}
                          allow="fullscreen; gamepad; autoplay"
                          referrerPolicy="no-referrer"
                          className="absolute top-0 left-0 max-w-none origin-top-left"
                          style={{
                            width: size.width,
                            height: size.height,
                            transform: `scale(${scale})`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <p>
                    {labels.status[portfolio.status === 'published' ? 'published' : 'draft']}{' '}
                    {labels.follows[follows]}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-foreground">
                    <button type="button" className={NOTE_ACTION} onClick={reload}>
                      {labels.reload}
                    </button>
                    {url && status !== 'expired' && (
                      <a
                        href={`${url}${page}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={texts.legal.newTab(labels.open)}
                        className={NOTE_ACTION}
                      >
                        {labels.open}
                      </a>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

export function SitePreview(props: SitePreviewProps) {
  const { portfolio, reload } = usePortfolio()
  return portfolio && <Preview {...props} portfolio={portfolio} onNotFound={reload} />
}
