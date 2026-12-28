import { safeRedirect } from './safe-redirect.js';

const APP = 'http://localhost:5173';

describe('safeRedirect', () => {
  it.each([
    ['/', `${APP}/`],
    ['/projects?tab=drafts#top', `${APP}/projects?tab=drafts#top`],
    ['/apiary', `${APP}/apiary`],
    ['/settings/../projects', `${APP}/projects`],
  ])('keeps the dashboard address %s', (value, expected) => {
    expect(safeRedirect(value, APP)).toBe(expected);
  });

  it.each([
    undefined,
    '',
    ['/projects'],
    'projects',
    '//evil.com',
    '/\\evil.com',
    '\\/evil.com',
    'https://evil.com',
    `${APP}/projects`,
    '/.//evil.com',
    '/%2e//evil.com',
    '/api',
    '/api/auth/github',
    '/x/../api/auth/github',
    '/\t/evil.com',
    '/\n/evil.com',
    '/a\u007f',
    'javascript:alert(1)',
    `/${'a'.repeat(512)}`,
  ])('sends %j to the home page', (value) => {
    expect(safeRedirect(value, APP)).toBe(`${APP}/`);
  });
});
