import { formatBytes } from '#lib/format-bytes'
import { texts } from '../../texts'

export function BundleHelp({ maxBytes }: { maxBytes: number }) {
  const labels = texts.projects.bundle.help

  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 text-sm text-muted-foreground">
        {labels.summary}
      </summary>
      <div className="flex flex-col gap-2 text-muted-foreground">
        <ol className="list-decimal pl-5">
          {labels.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{labels.limits(formatBytes(maxBytes, 1024))}</p>
        <p>{labels.offline}</p>
      </div>
    </details>
  )
}
