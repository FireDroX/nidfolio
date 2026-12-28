import { texts } from '../../texts'

export function SuspensionReason({ reason }: { reason?: string | null }) {
  const shown = reason?.trim()
  return (
    shown && (
      <p>
        {texts.appearance.publication.suspensionReason}{' '}
        <span className="whitespace-pre-wrap wrap-anywhere">{shown}</span>
      </p>
    )
  )
}
