export interface Health {
  status: 'ok'
}

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const response = await fetch('/api/health', { signal })
  if (!response.ok) {
    throw new Error(`GET /api/health answered ${response.status}`)
  }
  return (await response.json()) as Health
}
