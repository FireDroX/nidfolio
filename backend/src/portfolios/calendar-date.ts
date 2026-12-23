export function isCalendarDate(value: string, pattern: RegExp): boolean {
  if (!pattern.test(value)) {
    return false;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}
