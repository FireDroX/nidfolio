import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { AppearanceSettings } from '#api/appearance'
import { Alert } from '#components/ui/alert'
import { Button } from '#components/ui/button'
import { usePreview } from '#hooks/usePreview'
import { findInvalidColors } from '#lib/appearance-config'
import { apiErrorText } from '#lib/api-error-text'
import { usePortfolio } from '../../portfolio/usePortfolio'
import { texts } from '../../texts'

const DEVICES = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
}

type Device = keyof typeof DEVICES

const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads'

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

interface PreviewSectionProps {
  settings: AppearanceSettings
  suspended: boolean
}

export function PreviewSection({ settings, suspended }: PreviewSectionProps) {
  const headingId = useId()
  const { reload: reloadPortfolio } = usePortfolio()
  const valid = findInvalidColors(settings.config).length === 0
  const { status, url, error, reload } = usePreview(settings, {
    enabled: !suspended,
    valid,
    onNotFound: reloadPortfolio,
  })
  const [device, setDevice] = useState<Device>('desktop')
  const { ref, width } = useElementWidth(!suspended)
  const size = DEVICES[device]
  const scale = width > 0 ? Math.min(1, width / size.width) : 1
  const labels = texts.appearance.preview

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 border-t pt-4">
      <h2 id={headingId} className="text-lg font-semibold">
        {labels.heading}
      </h2>
      {suspended ? (
        <p>{labels.suspended}</p>
      ) : (
        <>
          <div className="flex flex-wrap justify-between gap-2">
            <div role="group" aria-label={labels.widths} className="flex gap-1">
              {(Object.keys(DEVICES) as Device[]).map((name) => (
                <Button
                  key={name}
                  type="button"
                  variant={device === name ? 'default' : 'outline'}
                  aria-pressed={device === name}
                  className="h-10"
                  onClick={() => setDevice(name)}
                >
                  {labels.devices[name]}
                </Button>
              ))}
            </div>
            <Button type="button" variant="outline" className="h-10" onClick={reload}>
              {labels.reload}
            </Button>
          </div>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {!valid ? labels.paused : status === 'loading' && labels.updating}
          </p>
          {status === 'expired' && <Alert>{labels.expired}</Alert>}
          {status === 'error' && error && (
            <Alert variant="destructive">{`${labels.failed} ${apiErrorText(error)}`}</Alert>
          )}
          <div ref={ref} className="w-full min-w-0 overflow-hidden">
            <div
              className="relative mx-auto overflow-hidden rounded-lg border bg-muted"
              style={{ width: size.width * scale, height: size.height * scale }}
            >
              {url && (
                <iframe
                  key={url}
                  src={url}
                  title={labels.frame}
                  sandbox={SANDBOX}
                  allow="fullscreen; gamepad; autoplay"
                  referrerPolicy="no-referrer"
                  className="absolute top-0 left-0 max-w-none origin-top-left"
                  style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
                />
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
