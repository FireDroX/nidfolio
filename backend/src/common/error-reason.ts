export function errorReason(error: unknown): string {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (code === undefined && error instanceof AggregateError) {
    return errorReason(error.errors[0] ?? { name });
  }
  return code ?? name ?? 'unknown';
}
