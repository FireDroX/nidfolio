import { cleanText } from './clean-text.js';

describe('cleanText', () => {
  it('cuts a run of combining marks, slow to normalise', () => {
    const marks = '\u0301\u0316'.repeat(20_000);
    expect(cleanText(`a${marks} fin`)).toHaveLength(34);
    expect(cleanText('Vie\u0323\u0302t Nam')).toBe('Vi\u1ec7t Nam');
  });

  it('removes control and invisible characters, without cutting words', () => {
    const hidden = [
      '\u0000',
      '\u0007',
      '\u000c',
      '\u007f',
      '\u0085',
      '\u00ad',
      '\u034f',
      '\u061c',
      '\u115f',
      '\u1160',
      '\u200b',
      '\u200d',
      '\u200e',
      '\u202e',
      '\u2060',
      '\u2066',
      '\u2800',
      '\u3164',
      '\ufe0f',
      '\ufeff',
      '\uffa0',
      '\ufffd',
      '\ud800',
      '\u{e0041}',
      '\u{e0100}',
      '\u0378',
    ];
    expect(cleanText(`Dé${hidden.join('')}veloppeur`)).toBe('Développeur');
  });

  it('turns every space, tab and icon into one plain space', () => {
    expect(cleanText('a\u00a0b\tc\u2009\u3000d\ue000e\u{f0000}f')).toBe(
      'a b c d e f',
    );
  });

  it('keeps one blank line at most, with trimmed lines', () => {
    expect(
      cleanText('  Titre \r\n\r\n \u2028\u2029\n  suite  \rfin \n\n'),
    ).toBe('Titre\n\nsuite\nfin');
  });

  it('composes accents', () => {
    expect(cleanText('e\u0301te\u0301')).toBe('été');
  });
});
