import type { GithubRepositoryDetails } from '../../auth/services/github-repositories-client.service.js';
import { toGithubProject } from './github-project.mapper.js';

const PUBLIC_ID = 'abcdefgh12345678';
const REPOSITORY: GithubRepositoryDetails = {
  id: 11,
  name: 'Orbite',
  description: 'A game in orbit.',
  language: 'TypeScript',
  url: 'https://github.com/ada/orbite',
  homepage: 'https://example.com/orbite',
  fork: false,
  pushedAt: null,
  languages: ['TypeScript', 'CSS'],
};

function map(changes: Partial<GithubRepositoryDetails> = {}) {
  return toGithubProject({ ...REPOSITORY, ...changes }, PUBLIC_ID, 'en');
}

describe('toGithubProject', () => {
  it('makes a published project from a repository', () => {
    expect(map()).toStrictEqual({
      publicId: PUBLIC_ID,
      slug: 'orbite',
      source: 'github',
      name: 'Orbite',
      description: { en: 'A game in orbit.' },
      type: null,
      stack: ['TypeScript', 'CSS'],
      contributors: [],
      repoUrl: 'https://github.com/ada/orbite',
      demoUrl: 'https://example.com/orbite',
      published: true,
      featured: false,
    });
  });

  it.each([null, '', ' \n\t '])('has no description from %j', (description) => {
    expect(map({ description }).description).toStrictEqual({});
  });

  it('cuts the texts to the limits of a project', () => {
    const project = map({
      name: 'n'.repeat(200),
      description: 'd'.repeat(6000),
      languages: Array<string>(25).fill('l'.repeat(50)),
    });
    expect(project.name).toBe('n'.repeat(120));
    expect(project.slug).toBe('n'.repeat(60));
    expect(project.description).toEqual({ en: 'd'.repeat(5000) });
    expect(project.stack).toEqual(Array<string>(20).fill('l'.repeat(40)));
  });

  it('cuts between characters, never inside one', () => {
    expect(map({ name: `${'a'.repeat(119)}🚀🚀` }).name).toBe(
      `${'a'.repeat(119)}🚀`,
    );
    expect(map({ name: `${'a'.repeat(119)} b` }).name).toBe('a'.repeat(119));
  });

  it('replaces lone surrogates and control characters', () => {
    const project = map({
      name: '\ta\u0000b\nc\ud800 ',
      description: 'one\r\ntwo\tthree\u0007four\udc00',
      languages: ['C\u0000#', '\u0001'],
    });
    expect(project.name).toBe('a b c\ufffd');
    expect(project.description).toEqual({
      en: 'one\r\ntwo three four\ufffd',
    });
    expect(project.stack).toEqual(['C #']);
  });

  it.each([
    null,
    '',
    'http://example.com',
    'example.com',
    'javascript:alert(1)',
    'https://user:secret@example.com',
    'https://exa mple.com',
    `https://example.com/${'a'.repeat(481)}`,
  ])('takes no demo address from %j', (homepage) => {
    expect(map({ homepage }).demoUrl).toBeNull();
  });

  it('trims the demo address', () => {
    expect(map({ homepage: ' https://example.com ' }).demoUrl).toBe(
      'https://example.com',
    );
  });
});
