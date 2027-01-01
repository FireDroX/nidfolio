import { toDrawableText } from './drawable-text.js';

const ASCII = (grapheme: string) => /^[ -~]*$/.test(grapheme);

describe('toDrawableText', () => {
  it('keeps, reduces or removes each grapheme and tells what it lost', () => {
    const lost: string[] = [];
    expect(
      toDrawableText('Noe\u0308l \u{1F389},\tC++\u200B', ASCII, (grapheme) =>
        lost.push(grapheme),
      ),
    ).toBe('Noel, C++');
    expect(lost).toEqual(['ë', '\u{1F389}']);
  });
});
