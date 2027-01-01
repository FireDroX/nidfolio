import { contrastRatio, mixWithWhite, PAPER, readableOn } from './cv-colors.js';

describe('CV colours', () => {
  it('measures the contrast of WCAG', () => {
    expect(contrastRatio('#000000', PAPER)).toBeCloseTo(21);
    expect(contrastRatio(PAPER, PAPER)).toBe(1);
    expect(contrastRatio('#767676', PAPER)).toBeCloseTo(4.54, 2);
  });

  it('keeps a colour that can already be read', () => {
    expect(readableOn('#6c563f', PAPER)).toBe('#6c563f');
  });

  it.each(['#fcee0a', '#8ab4ff', '#ffffff', '#e24b8f'])(
    'darkens %s until it can be read, without changing its hue',
    (color) => {
      const darker = readableOn(color, PAPER);
      const ratio = contrastRatio(darker, PAPER);
      const channels = (value: string) =>
        [1, 3, 5].map((start) =>
          Number.parseInt(value.slice(start, start + 2), 16),
        );
      const original = channels(color);
      const factor = Math.max(...channels(darker)) / Math.max(...original);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      expect(ratio).toBeLessThan(6);
      channels(darker).forEach((value, index) => {
        expect(Math.abs(value - original[index] * factor)).toBeLessThan(1.5);
      });
    },
  );

  it('mixes a colour with white', () => {
    expect(mixWithWhite('#000000', 0)).toBe(PAPER);
    expect(mixWithWhite('#000000', 1)).toBe('#000000');
    expect(mixWithWhite('#1f4ccc', 0.5)).toBe('#8fa6e6');
  });
});
