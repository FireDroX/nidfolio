export function wholeSecond(time: number): Date {
  return new Date(Math.floor(time / 1000) * 1000);
}
