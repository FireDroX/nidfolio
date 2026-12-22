import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
  it.each([
    ['/', '/'],
    ['/account', '/account'],
    ['/projects?tab=drafts#top', '/projects?tab=drafts#top'],
    ['/apiary', '/apiary'],
    ['/login-help', '/login-help'],
    ['/settings/../projects', '/projects'],
  ])('keeps the dashboard address %s', (value, expected) => {
    expect(safeRedirect(value)).toBe(expected)
  })

  it.each([
    undefined,
    null,
    '',
    ['/projects'],
    'projects',
    'https://evil.com',
    `${window.location.origin}/account`,
    'javascript:alert(1)',
    '//evil.com',
    `//${window.location.host}/account`,
    '/\\evil.com',
    '/\\\\evil.com',
    '\\/evil.com',
    '/.//evil.com',
    '/%2e//evil.com',
    '/\t/evil.com',
    '/\n/evil.com',
    '/a\u007f',
    '/api',
    '/api/auth/github',
    '/x/../api/auth/github',
    '/login',
    '/login?redirect=%2F',
    '/login/deeper',
    '/Login',
    '/x/../login',
    `/${'a'.repeat(512)}`,
  ])('sends %j to the home page', (value) => {
    expect(safeRedirect(value)).toBe('/')
  })
})
