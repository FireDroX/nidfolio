import { texts } from '../texts'

export function addressError(address: string) {
  const errors = texts.form.addressErrors
  if (!address.trim()) {
    return errors.empty
  }
  let parsed: URL
  try {
    parsed = new URL(address)
  } catch {
    return errors.incomplete
  }
  if (parsed.protocol !== 'https:') {
    return errors.insecure
  }
  return parsed.username || parsed.password ? errors.credentials : undefined
}
