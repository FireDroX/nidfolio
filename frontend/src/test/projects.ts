import type { Reply } from './api'

export const project = (publicId: string, name: string, changes: object = {}) => ({
  publicId,
  slug: name.toLowerCase(),
  name,
  description: {},
  type: null as string | null,
  source: 'link',
  stack: [] as string[],
  contributors: [] as string[],
  repoUrl: null as string | null,
  demoUrl: 'https://example.com/demo' as string | null,
  url: `https://sites.example.test/ada/projects/${name.toLowerCase()}`,
  playable: false,
  imageVersion: null as string | null,
  published: true,
  featured: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...changes,
})

export const json =
  (body: unknown, code = 200): Reply =>
  () =>
    Response.json(body, { status: code })

export const quotaOf = (changes: object = {}) =>
  json({
    maxProjects: 5,
    maxBundleBytes: 50 * 1024 * 1024,
    maxStorageBytes: 100 * 1024 * 1024,
    usedStorageBytes: 0,
    ...changes,
  })
