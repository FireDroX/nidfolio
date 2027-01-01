import type { FeedbackMessage } from '../../feedback/entities/feedback-message.entity.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import type { Project } from '../../projects/entities/project.entity.js';
import type { User } from '../../users/entities/user.entity.js';
import {
  type ExportedPortfolio,
  toAccountExport,
} from './account-export.mapper.js';

const DATE = new Date('2026-12-22T10:00:00Z');

const ACCOUNT = {
  id: 41,
  email: 'ada@example.org',
  plan: 'free',
  role: 'user',
  createdAt: DATE,
  sessionVersion: 9,
  termsAcceptedAt: null,
} as User;

const SIGN_IN = {
  provider: 'github',
  providerUserId: '7',
  userId: 41,
  login: 'ada',
};

const PORTFOLIO = {
  id: 42,
  userId: 41,
  username: 'ada',
  status: 'draft',
  displayName: 'Ada',
  headline: { fr: 'Bonjour' },
  avatarKey: 'portfolios/42/avatar-secret.png',
  templateId: 43,
  template: { id: 43, slug: 'minimal', previewKey: 'previews/secret.png' },
  config: { version: 1 },
  createdAt: DATE,
  updatedAt: DATE,
  firstPublishedAt: null,
  linkCopiedAt: null,
} as unknown as Portfolio;

const PROJECT = {
  id: 44,
  portfolioId: 42,
  publicId: 'abcdefgh12345678',
  slug: 'game',
  published: false,
  imageKey: 'portfolios/42/projects/abcdefgh12345678/image-secret.webp',
  bundleKey: 'portfolios/42/projects/abcdefgh12345678/bundle-secret',
  bundleBytes: '45',
} as Project;

function exported(changes: Partial<ExportedPortfolio> = {}): ExportedPortfolio {
  return {
    portfolio: PORTFOLIO,
    links: [
      { id: 46, portfolioId: 42, kind: 'github', label: 'GitHub' } as never,
    ],
    pathSteps: [{ id: 47, portfolioId: 42, place: 'Lyon' } as never],
    skills: [{ id: 48, portfolioId: 42, name: 'TypeScript' } as never],
    projects: [PROJECT],
    cvSettings: null,
    ...changes,
  };
}

const FEEDBACK = [
  {
    id: 49,
    userId: 41,
    page: '/projects',
    message: 'Stuck here',
    browser: null,
    system: null,
    createdAt: DATE,
    resolvedAt: null,
  },
  {
    id: 50,
    userId: 41,
    page: '/path',
    message: 'Fixed since',
    browser: 'Firefox 142',
    system: 'Linux',
    createdAt: DATE,
    resolvedAt: DATE,
  },
] as FeedbackMessage[];

function serialize(source: ExportedPortfolio | null) {
  return JSON.stringify(
    toAccountExport(DATE, ACCOUNT, [SIGN_IN], source, FEEDBACK, null),
  );
}

describe('toAccountExport', () => {
  it('describes an account without a portfolio', () => {
    expect(JSON.parse(serialize(null))).toEqual({
      exportedAt: DATE.toISOString(),
      account: {
        email: 'ada@example.org',
        plan: 'free',
        role: 'user',
        createdAt: DATE.toISOString(),
        termsAcceptedAt: null,
        signInMethods: [
          { provider: 'github', providerUserId: '7', login: 'ada' },
        ],
      },
      portfolio: null,
      previousVersion: null,
      feedback: [
        {
          page: '/projects',
          message: 'Stuck here',
          browser: null,
          system: null,
          createdAt: DATE.toISOString(),
          resolvedAt: null,
        },
        {
          page: '/path',
          message: 'Fixed since',
          browser: 'Firefox 142',
          system: 'Linux',
          createdAt: DATE.toISOString(),
          resolvedAt: DATE.toISOString(),
        },
      ],
    });
  });

  it('gives an empty list to an account without feedback messages', () => {
    expect(toAccountExport(DATE, ACCOUNT, [], null, [], null).feedback).toEqual(
      [],
    );
  });

  it('gives the date the terms were accepted', () => {
    const { account } = toAccountExport(
      DATE,
      { ...ACCOUNT, termsAcceptedAt: DATE },
      [],
      null,
      [],
      null,
    );
    expect(account.termsAcceptedAt).toBe(DATE);
  });

  it('replaces storage keys with the paths inside the archive', () => {
    const { portfolio } = toAccountExport(
      DATE,
      ACCOUNT,
      [],
      exported(),
      [],
      null,
    );
    expect(portfolio).toMatchObject({
      username: 'ada',
      template: 'minimal',
      avatar: 'images/avatar.png',
      links: [{ kind: 'github', label: 'GitHub' }],
      pathSteps: [{ place: 'Lyon' }],
      skills: [{ name: 'TypeScript' }],
      projects: [
        {
          publicId: 'abcdefgh12345678',
          published: false,
          image: 'images/projects/abcdefgh12345678.webp',
          files: 'projects/abcdefgh12345678/',
        },
      ],
    });
  });

  it.each([null, DATE])(
    'gives the date of the first publication: %s',
    (firstPublishedAt) => {
      const { portfolio } = toAccountExport(
        DATE,
        ACCOUNT,
        [],
        exported({ portfolio: { ...PORTFOLIO, firstPublishedAt } }),
        [],
        null,
      );
      expect(portfolio?.firstPublishedAt).toBe(firstPublishedAt);
    },
  );

  it.each([null, DATE])(
    'gives the date of the first copy of the link: %s',
    (linkCopiedAt) => {
      const { portfolio } = toAccountExport(
        DATE,
        ACCOUNT,
        [],
        exported({ portfolio: { ...PORTFOLIO, linkCopiedAt } }),
        [],
        null,
      );
      expect(portfolio?.linkCopiedAt).toBe(linkCopiedAt);
    },
  );

  it('leaves out storage keys, numeric ids and the session version', () => {
    const json = serialize(exported());
    expect(json).not.toMatch(/secret|portfolios\//);
    expect(json).not.toMatch(
      /"(id|userId|portfolioId|templateId|avatarKey|imageKey|bundleKey|bundleBytes|sessionVersion)":/,
    );
  });

  it.each([
    null,
    {
      title: { fr: 'Développeuse' },
      phone: '06 12 34 56 78',
      projects: ['abcdefgh12345678'],
    },
  ])('gives the CV settings of the portfolio: %j', (cvSettings) => {
    const { portfolio } = toAccountExport(
      DATE,
      ACCOUNT,
      [],
      exported({ cvSettings }),
      [],
      null,
    );
    expect(portfolio?.cvSettings).toStrictEqual(cvSettings);
  });

  it('gives the previous version without its hashes or internal ids', () => {
    const content = { skills: [{ category: 'Web', name: 'Old' }] };
    const version = {
      userId: 41,
      appliedAt: DATE,
      expiresAt: DATE,
      content,
      applied: {
        skills: 'a-hash',
        projects: [{ publicId: 'abcdefgh12345678', hash: 'another-hash' }],
      },
    };
    const { previousVersion } = toAccountExport(
      DATE,
      ACCOUNT,
      [],
      null,
      [],
      version,
    );
    expect(previousVersion).toStrictEqual({
      appliedAt: DATE,
      expiresAt: DATE,
      content,
      addedProjects: ['abcdefgh12345678'],
    });
  });

  it('answers null to a missing image or bundle', () => {
    const { portfolio } = toAccountExport(
      DATE,
      ACCOUNT,
      [],
      exported({
        portfolio: { ...PORTFOLIO, avatarKey: null },
        projects: [{ ...PROJECT, imageKey: null, bundleKey: null }],
      }),
      [],
      null,
    );
    expect(portfolio?.avatar).toBeNull();
    expect(portfolio?.projects[0]).toMatchObject({ image: null, files: null });
  });
});
