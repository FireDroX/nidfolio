import type { ImportOutcome } from '#hooks/useGithubImport'
import { githubReasonText } from '#lib/github-reason-text'
import { texts } from '../../texts'

export function ImportOutcomes({ outcomes }: { outcomes: ImportOutcome[] }) {
  const labels = texts.githubImport

  return (
    <ul className="flex list-disc flex-col gap-1 pl-5">
      {outcomes.map(({ id, name, status, reason }) => (
        <li key={id} className="min-w-0 wrap-anywhere">
          <span className="font-semibold">{name}</span> : {labels.statuses[status]}
          {status === 'refused' && `. ${githubReasonText(reason) ?? labels.refused}`}
        </li>
      ))}
    </ul>
  )
}
