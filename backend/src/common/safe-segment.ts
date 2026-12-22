const UNSAFE_CHARACTERS = /[/\\\p{Cc}]/u;

export function isSafeSegment(segment: string): boolean {
  return (
    segment !== '' &&
    !segment.startsWith('.') &&
    !UNSAFE_CHARACTERS.test(segment)
  );
}
