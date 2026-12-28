import { describe, expect, it } from 'vitest'
import { templatePreview } from './template-previews'

const slugs = Object.keys(import.meta.glob('../../../../templates/*/theme.json')).map((path) =>
  path.split('/').at(-2)!,
)

describe('templatePreview', () => {
  it('finds the templates of the repository', () => {
    expect(slugs).toContain('signature')
    expect(slugs).toContain('minimal')
  })

  it.each(slugs)('has a preview of the %s template', (slug) => {
    expect(templatePreview(slug)).toMatch(new RegExp(`${slug}.*\\.jpg$`))
  })

  it.each(['unknown', 'constructor'])('has none for %s', (slug) => {
    expect(templatePreview(slug)).toBeUndefined()
  })
})
