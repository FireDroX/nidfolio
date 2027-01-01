const SEGMENTER = new Intl.Segmenter('und', { granularity: 'grapheme' });

export function splitGraphemes(text: string): string[] {
  return Array.from(SEGMENTER.segment(text), ({ segment }) => segment);
}

export function toDrawableText(
  text: string,
  canDraw: (grapheme: string) => boolean,
  onLoss?: (grapheme: string) => void,
): string {
  const spaced = text
    .normalize('NFC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[\s\p{Cc}]+/gu, ' ');
  return splitGraphemes(spaced)
    .map((grapheme) => {
      if (canDraw(grapheme)) {
        return grapheme;
      }
      onLoss?.(grapheme);
      const base = grapheme.normalize('NFD').replace(/\p{M}/gu, '');
      return canDraw(base) ? base : '';
    })
    .join('')
    .replace(/ {2,}/g, ' ')
    .replace(/ ,/g, ',')
    .trim();
}
