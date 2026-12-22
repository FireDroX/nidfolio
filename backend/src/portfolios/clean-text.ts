export function cleanText(value: string | null): string | null {
  return value?.toWellFormed().trim() || null;
}
