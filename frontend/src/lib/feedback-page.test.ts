import { describe, expect, it } from 'vitest'
import { feedbackPage } from './feedback-page'

const ACCEPTED = /^\/(?!\/|api(?:\/|$))[^\s?#\\\p{C}]*$/u

describe('feedbackPage', () => {
  it.each([
    ['/', '/'],
    ['/projects/import', '/projects/import'],
    ['/projects?tab=1', '/projectstab=1'],
    ['/a b\tc\nd', '/abcd'],
    ['/a#b\\c', '/abc'],
    ['/a\u0000b\u202Ec\u200Bd', '/abcd'],
    ['//evil.example', '/evil.example'],
    ['/ //evil.example', '/evil.example'],
    ['/api', '/'],
    ['//api/auth/me', '/'],
    ['/apiary', '/apiary'],
  ])('turns %j into %j', (pathname, expected) => {
    expect(feedbackPage(pathname)).toBe(expected)
    expect(expected).toMatch(ACCEPTED)
  })

  it('cuts to 200 characters without splitting one', () => {
    const page = feedbackPage(`/${'a'.repeat(198)}🎮🎮`)

    expect(page).toBe(`/${'a'.repeat(198)}🎮`)
    expect([...page]).toHaveLength(200)
  })
})
