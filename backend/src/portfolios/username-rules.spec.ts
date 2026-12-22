import { findUsernameProblem } from './username-rules.js';

describe('findUsernameProblem', () => {
  it.each(['abc', 'a-1', '123', 'firedrox', 'admin2', 'a'.repeat(30)])(
    'accepts %j',
    (username) => {
      expect(findUsernameProblem(username)).toBeNull();
    },
  );

  it.each([
    '',
    'ab',
    'a'.repeat(31),
    'Adrien',
    'ADMIN',
    ' abc',
    'abc ',
    'abc\n',
    '-abc',
    'abc-',
    'a_b',
    'a.b',
    'a/b',
    '_preview',
    'été',
  ])('finds %j invalid', (username) => {
    expect(findUsernameProblem(username)).toBe('invalid');
  });

  it.each(['admin', 'api', 'www', 'templates'])(
    'finds %j reserved',
    (username) => {
      expect(findUsernameProblem(username)).toBe('reserved');
    },
  );
});
