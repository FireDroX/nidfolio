import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { Theme } from '../theme/theme.interface.js';
import {
  type ShareCardSource,
  shareCardVersion,
  toShareCard,
} from './share-card.mapper.js';

const PALETTE = {
  bg: '#000000',
  surface: '#111111',
  ink: '#eeeeee',
  muted: '#999999',
  accent: '#ff0000',
};
const THEME: Theme = {
  name: 'Theme',
  mode: 'auto',
  colors: { dark: PALETTE, light: { ...PALETTE, bg: '#ffffff' } },
  fonts: { display: 'urbanist', text: 'inter' },
};
const PORTFOLIO = {
  username: 'firedrox',
  displayName: 'Adrien',
  headline: { fr: 'Développeur', en: 'Developer' },
  defaultLocale: 'fr',
  avatarKey: 'portfolios/1/avatar-0a.webp',
} as unknown as Portfolio;
const PROJECT = {
  slug: 'game',
  name: 'Game',
  description: { fr: 'Jeu' },
  imageKey: null,
} as unknown as Project;
const SOURCE: ShareCardSource = {
  portfolio: PORTFOLIO,
  project: null,
  theme: THEME,
  locale: 'fr',
  origins: {
    site: new URL('https://site.example.test:8443'),
  } as ShareCardSource['origins'],
};

const card = (changes: Partial<ShareCardSource> = {}) =>
  toShareCard({ ...SOURCE, ...changes });

const withPortfolio = (changes: Partial<Portfolio>) =>
  card({ portfolio: { ...PORTFOLIO, ...changes } });

describe('toShareCard', () => {
  it('describes a portfolio with its avatar', () => {
    expect(card()).toEqual({
      title: 'Adrien',
      fallbackTitle: 'firedrox',
      subtitle: 'Développeur',
      author: null,
      address: 'site.example.test:8443/firedrox',
      colors: PALETTE,
      fonts: THEME.fonts,
      picture: { key: 'portfolios/1/avatar-0a.webp', shape: 'circle' },
    });
    expect(card({ locale: 'en' }).subtitle).toBe('Developer');
  });

  it('describes a project and its author', () => {
    expect(card({ project: PROJECT, locale: 'en' })).toMatchObject({
      title: 'Game',
      fallbackTitle: 'game',
      subtitle: 'Jeu',
      author: 'Adrien',
      picture: null,
    });
    expect(
      card({ project: { ...PROJECT, imageKey: 'a.webp', description: {} } }),
    ).toMatchObject({
      subtitle: null,
      picture: { key: 'a.webp', shape: 'thumbnail' },
    });
  });

  it.each([
    ['auto', '#000000'],
    ['dark', '#000000'],
    ['light', '#ffffff'],
  ] as const)('takes the colours of the %s mode', (mode, bg) => {
    expect(card({ theme: { ...THEME, mode } }).colors.bg).toBe(bg);
  });
});

describe('shareCardVersion', () => {
  const version = shareCardVersion(card());

  it('stays the same for the same content', () => {
    expect(version).toMatch(/^[0-9a-f]{16}$/);
    expect(shareCardVersion(card())).toBe(version);
  });

  it.each([
    ['name', withPortfolio({ displayName: 'Ada' })],
    ['headline', withPortfolio({ headline: { fr: 'Ingénieur' } })],
    ['avatar', withPortfolio({ avatarKey: 'portfolios/1/avatar-0b.webp' })],
    ['removed avatar', withPortfolio({ avatarKey: null })],
    ['language', card({ locale: 'en' })],
    ['colours', card({ theme: { ...THEME, mode: 'light' } })],
    [
      'fonts',
      card({
        theme: { ...THEME, fonts: { display: 'inter', text: 'inter' } },
      }),
    ],
  ])('changes with the %s', (_, changed) => {
    expect(shareCardVersion(changed)).not.toBe(version);
  });
});
