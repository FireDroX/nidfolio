import {
  displayUrl,
  httpsUrl,
  linkIcon,
  readGithubLogin,
} from './site-links.js';

describe('site links', () => {
  it.each([
    ['https://example.org/a', 'https://example.org/a'],
    ['http://example.org', null],
    ['javascript:alert(1)', null],
    ['', null],
    [null, null],
  ])('keeps only https: %j', (url, expected) => {
    expect(httpsUrl(url)).toBe(expected);
  });

  it('shortens an address', () => {
    expect(displayUrl('https://www.linkedin.com/in/someone/')).toBe(
      'linkedin.com/in/someone',
    );
  });

  it.each([
    ['other', 'https://fr.fiverr.com/s/abc', 'fiverr'],
    ['other', 'https://ko-fi.com/someone', 'kofi'],
    ['github', 'https://example.com/profile', 'github'],
    ['website', 'https://notgithub.com', 'link'],
  ] as const)('finds the icon of a %s link to %s', (kind, url, icon) => {
    expect(linkIcon({ kind, url })).toBe(icon);
  });

  it.each([
    ['https://github.com/FireDroX/nestwiki', 'FireDroX'],
    ['https://github.com/', null],
    ['https://example.com/FireDroX', null],
    [null, null],
  ])('reads the login in %j', (url, login) => {
    expect(readGithubLogin(url)).toBe(login);
  });
});
