export const PAPER = '#ffffff';
export const MINIMUM_CONTRAST = 4.5;

const DARKENING_STEPS = 20;

function channels(color: string): number[] {
  return [1, 3, 5].map((start) =>
    Number.parseInt(color.slice(start, start + 2), 16),
  );
}

function toColor(values: number[]): string {
  return `#${values
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('')}`;
}

function luminance(color: string): number {
  const [red, green, blue] = channels(color).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(first: string, second: string): number {
  const [darker, lighter] = [luminance(first), luminance(second)].sort(
    (a, b) => a - b,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

export function readableOn(color: string, background: string): string {
  for (let step = DARKENING_STEPS; step > 0; step -= 1) {
    const darker = toColor(
      channels(color).map((value) => (value * step) / DARKENING_STEPS),
    );
    if (contrastRatio(darker, background) >= MINIMUM_CONTRAST) {
      return darker;
    }
  }
  return '#000000';
}

export function mixWithWhite(color: string, share: number): string {
  return toColor(channels(color).map((value) => 255 - (255 - value) * share));
}
