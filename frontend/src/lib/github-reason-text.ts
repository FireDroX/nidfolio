import { texts } from '../texts'

const REASONS = new Map(Object.entries(texts.githubImport.reasons))

export function githubReasonText(reason = '') {
  return REASONS.get(reason)
}
