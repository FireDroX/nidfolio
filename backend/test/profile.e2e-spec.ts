import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { PortfolioRepository } from '../src/portfolios/persistence/portfolio.repository.js';
import {
  ABOUT_MAX_LENGTH,
  BIO_MAX_LENGTH,
  CONTACT_EMAIL_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  DURATION_MAX_MONTHS,
  DURATION_MIN_MONTHS,
  HEADLINE_MAX_LENGTH,
  LINK_LABEL_MAX_LENGTH,
  LINK_URL_MAX_LENGTH,
  LINKS_MAX_COUNT,
  LOCATION_MAX_LENGTH,
} from '../src/portfolios/profile.constants.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';

const APP = 'http://app.localhost:5173';
const ROUNDS = 10;
const SCRIPT = '<script>alert(1)</script>';
const ESCAPED_SCRIPT = '&lt;script&gt;alert(1)&lt;/script&gt;';

const ROUTES = [
  ['get', '/api/portfolio/profile', undefined],
  ['patch', '/api/portfolio/profile', { location: 'Lyon' }],
  ['put', '/api/portfolio/availability', { lookingFor: 'job' }],
  ['delete', '/api/portfolio/availability', undefined],
  ['put', '/api/portfolio/links', { links: [] }],
] as const;

type Method = (typeof ROUTES)[number][0];

interface Account {
  id: number;
  cookie: string;
}

const GITHUB = {
  kind: 'github',
  label: 'GitHub',
  url: 'https://github.com/ada',
};
const LINKEDIN = {
  kind: 'linkedin',
  label: 'LinkedIn',
  url: 'https://www.linkedin.com/in/ada',
};
const WEBSITE = {
  kind: 'website',
  label: 'Blog',
  url: 'https://ada.example.org/',
};

const NEW_PROFILE = {
  displayName: 'ada',
  headline: { fr: 'Bienvenue sur mon portfolio', en: null },
  bio: { fr: null, en: null },
  about: { fr: null, en: null },
  location: null,
  contactEmail: null,
  defaultLocale: 'fr',
  availability: null,
  links: [],
  hasAvatar: false,
};

describe('profile, availability and links', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let accounts = 0;
  let visitors = 0;

  function api(method: Method, path: string, account?: Account): request.Test {
    visitors += 1;
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', 'app.localhost:5173')
      .set('Origin', APP)
      .set(
        'X-Forwarded-For',
        `10.0.${Math.floor(visitors / 250)}.${visitors % 250}`,
      );
    return account ? test.set('Cookie', account.cookie) : test;
  }

  function read(account: Account): request.Test {
    return api('get', '/api/portfolio/profile', account);
  }

  function patch(account: Account, body: object): request.Test {
    return api('patch', '/api/portfolio/profile', account).send(body);
  }

  function setAvailability(account: Account, body: object): request.Test {
    return api('put', '/api/portfolio/availability', account).send(body);
  }

  function setLinks(account: Account, links: unknown): request.Test {
    return api('put', '/api/portfolio/links', account).send({ links });
  }

  async function createAccount(): Promise<Account> {
    accounts += 1;
    const email = `profile-${accounts}@example.org`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, `student-${accounts}`, email),
      `10.1.${Math.floor(accounts / 250)}.${accounts % 250}`,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, cookie };
  }

  async function createOwner(
    username = 'ada',
    template = 'minimal',
  ): Promise<Account> {
    const account = await createAccount();
    await api('get', '/api/portfolio', account).expect(404);
    await request(app.getHttpServer())
      .post('/api/portfolio')
      .set('Host', 'app.localhost:5173')
      .set('Origin', APP)
      .set('Cookie', account.cookie)
      .send({ username, template, acceptsTerms: true })
      .expect(201);
    return account;
  }

  function stored({ id }: Account): Promise<Portfolio> {
    return database.manager.findOneByOrFail(Portfolio, { userId: id });
  }

  async function storedLinks(account: Account): Promise<Link[]> {
    const { id } = await stored(account);
    return database.manager.find(Link, {
      where: { portfolioId: id },
      order: { position: 'ASC' },
    });
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(() => vi.unstubAllGlobals());

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  describe('access', () => {
    it.each(ROUTES)(
      'requires a session on %s %s',
      async (method, path, body) => {
        const forged = { id: 0, cookie: 'accessToken=forged' };
        for (const account of [undefined, forged]) {
          const response = await api(method, path, account).send(body);
          expect(response.status).toBe(401);
          expect(response.headers['cache-control']).toBe('no-store');
        }
      },
    );

    it.each(ROUTES)(
      'answers 404 without a portfolio on %s %s',
      async (method, path, body) => {
        const account = await createAccount();
        const response = await api(method, path, account).send(body);
        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Portfolio not found' });
        expect(response.headers['cache-control']).toBe('no-store');
      },
    );

    it.each(ROUTES)(
      'answers %s %s with the whole profile, never cached',
      async (method, path, body) => {
        const account = await createOwner();
        const response = await api(method, path, account).send(body);
        expect(response.status).toBe(200);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(Object.keys(response.body as object).sort()).toEqual(
          Object.keys(NEW_PROFILE).sort(),
        );
      },
    );

    it.each(ROUTES.filter(([method]) => method !== 'get'))(
      'refuses %s %s without an Origin header',
      async (method, path, body) => {
        const account = await createOwner();
        const before = await stored(account);
        const response = await request(app.getHttpServer())
          [method](path)
          .set('Host', 'app.localhost:5173')
          .set('Cookie', account.cookie)
          .send(body);
        expect(response.status).toBe(403);
        await expect(stored(account)).resolves.toEqual(before);
      },
    );

    it('only touches the portfolio of the signed-in account', async () => {
      const first = await createOwner('first');
      const second = await createOwner('second');
      await setAvailability(second, { lookingFor: 'freelance' }).expect(200);
      await setLinks(second, [WEBSITE]).expect(200);
      const before = await stored(second);
      const linksBefore = await storedLinks(second);
      const { id } = before;

      await patch(first, {
        displayName: 'Grace',
        location: 'Lyon',
      }).expect(200);
      await setAvailability(first, { lookingFor: 'job' }).expect(200);
      await api(
        'delete',
        `/api/portfolio/availability?portfolioId=${id}&userId=${second.id}`,
        first,
      ).expect(200);
      await setLinks(first, [GITHUB]).expect(200);

      await expect(stored(second)).resolves.toEqual(before);
      await expect(storedLinks(second)).resolves.toEqual(linksBefore);
      const own = await api(
        'get',
        `/api/portfolio/profile?portfolioId=${id}&userId=${second.id}`,
        first,
      );
      expect(own.body).toMatchObject({
        displayName: 'Grace',
        links: [GITHUB],
      });
    });
  });

  describe('request bodies', () => {
    const link = (changes: object) => ({ links: [{ ...GITHUB, ...changes }] });
    const long = (length: number) => 'a'.repeat(length + 1);

    it.each<[Method, string, object, string]>([
      ...['id', 'userId', 'portfolioId'].flatMap(
        (name): [Method, string, object, string][] => [
          ['patch', 'profile', { location: 'Lyon', [name]: 1 }, name],
          ['put', 'availability', { lookingFor: 'job', [name]: 1 }, name],
          ['put', 'links', { links: [], [name]: 1 }, name],
          ['put', 'links', link({ [name]: 1 }), name],
        ],
      ),
      ['patch', 'profile', { username: 'eve' }, 'username'],
      ['patch', 'profile', { headline: { de: 'x' } }, 'de'],
      [
        'patch',
        'profile',
        { displayName: long(DISPLAY_NAME_MAX_LENGTH) },
        'displayName',
      ],
      ['patch', 'profile', { displayName: null }, 'displayName'],
      ['patch', 'profile', { displayName: 1 }, 'displayName'],
      ['patch', 'profile', { displayName: '  ' }, 'displayName'],
      [
        'patch',
        'profile',
        { headline: { fr: long(HEADLINE_MAX_LENGTH) } },
        'headline',
      ],
      ['patch', 'profile', { headline: 'Bonjour' }, 'headline'],
      ['patch', 'profile', { headline: null }, 'headline'],
      ['patch', 'profile', { headline: {} }, 'headline'],
      ['patch', 'profile', { headline: { fr: null } }, 'headline'],
      ['patch', 'profile', { defaultLocale: 'en' }, 'headline'],
      ['patch', 'profile', { bio: { en: long(BIO_MAX_LENGTH) } }, 'bio'],
      ['patch', 'profile', { bio: { fr: ['x'] } }, 'bio'],
      ['patch', 'profile', { about: { fr: long(ABOUT_MAX_LENGTH) } }, 'about'],
      ['patch', 'profile', { about: [] }, 'about'],
      ['patch', 'profile', { location: long(LOCATION_MAX_LENGTH) }, 'location'],
      ['patch', 'profile', { location: false }, 'location'],
      [
        'patch',
        'profile',
        { contactEmail: long(CONTACT_EMAIL_MAX_LENGTH) },
        'contactEmail',
      ],
      ['patch', 'profile', { contactEmail: 3 }, 'contactEmail'],
      ['patch', 'profile', { contactEmail: SCRIPT }, 'contactEmail'],
      ['patch', 'profile', { defaultLocale: 'de' }, 'defaultLocale'],
      ['patch', 'profile', { defaultLocale: null }, 'defaultLocale'],
      ['put', 'availability', {}, 'lookingFor'],
      ['put', 'availability', { lookingFor: null }, 'lookingFor'],
      ['put', 'availability', { lookingFor: 'holiday' }, 'lookingFor'],
      [
        'put',
        'availability',
        { lookingFor: 'job', availableFrom: '2027-02-30' },
        'availableFrom',
      ],
      [
        'put',
        'availability',
        { lookingFor: 'job', availableFrom: 2027 },
        'availableFrom',
      ],
      [
        'put',
        'availability',
        { lookingFor: 'job', durationMonths: DURATION_MIN_MONTHS - 1 },
        'durationMonths',
      ],
      [
        'put',
        'availability',
        { lookingFor: 'job', durationMonths: DURATION_MAX_MONTHS + 1 },
        'durationMonths',
      ],
      [
        'put',
        'availability',
        { lookingFor: 'job', durationMonths: 1.5 },
        'durationMonths',
      ],
      [
        'put',
        'availability',
        { lookingFor: 'job', durationMonths: '6' },
        'durationMonths',
      ],
      ['put', 'links', {}, 'links'],
      ['put', 'links', { links: null }, 'links'],
      ['put', 'links', { links: GITHUB }, 'links'],
      ['put', 'links', { links: ['https://example.org'] }, 'links'],
      [
        'put',
        'links',
        { links: Array(LINKS_MAX_COUNT + 1).fill(GITHUB) },
        'links',
      ],
      ['put', 'links', link({ kind: 'twitter' }), 'links'],
      ['put', 'links', link({ label: '' }), 'links'],
      ['put', 'links', link({ label: '   ' }), 'links'],
      ['put', 'links', link({ label: long(LINK_LABEL_MAX_LENGTH) }), 'links'],
      ['put', 'links', link({ url: long(LINK_URL_MAX_LENGTH) }), 'links'],
      ['put', 'links', link({ url: 'javascript:alert(1)' }), 'links'],
      ['put', 'links', link({ url: `javascript:${SCRIPT}` }), 'links'],
      ['put', 'links', link({ url: 'http://example.org' }), 'links'],
      ['put', 'links', link({ url: 'https://ada:pw@example.org' }), 'links'],
      ['put', 'links', { links: [{ kind: 'other', label: 'x' }] }, 'url'],
    ])('%s %s refuses %j and names %s', async (method, route, body, field) => {
      const account = await createOwner();
      await setAvailability(account, { lookingFor: 'internship' });
      await setLinks(account, [WEBSITE]);
      const before = (await read(account)).body as object;
      const response = await api(
        method,
        `/api/portfolio/${route}`,
        account,
      ).send(body);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field });
      expect((await read(account)).body).toEqual(before);
    });

    it.each([
      ['an empty change', {}],
      ['a list', [{ location: 'Lyon' }]],
    ])('refuses %s', async (_label, body) => {
      const response = await patch(await createOwner(), body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid request' });
    });

    it('accepts every value at its limit', async () => {
      const account = await createOwner();
      const full = (length: number) => '🎓'.repeat(length);
      const label = (length: number) => 'b'.repeat(length);
      const contactEmail = [
        `${'a'.repeat(61)}@${label(63)}`,
        label(63),
        label(61),
        'fr',
      ].join('.');
      expect(contactEmail).toHaveLength(CONTACT_EMAIL_MAX_LENGTH);
      const changes = {
        displayName: full(DISPLAY_NAME_MAX_LENGTH),
        headline: {
          fr: full(HEADLINE_MAX_LENGTH),
          en: full(HEADLINE_MAX_LENGTH),
        },
        bio: { fr: full(BIO_MAX_LENGTH), en: full(BIO_MAX_LENGTH) },
        about: { fr: full(ABOUT_MAX_LENGTH), en: full(ABOUT_MAX_LENGTH) },
        location: full(LOCATION_MAX_LENGTH),
        contactEmail,
      };
      await patch(account, changes).expect(200);
      const links = Array.from({ length: LINKS_MAX_COUNT }, () => ({
        kind: 'other',
        label: full(LINK_LABEL_MAX_LENGTH),
        url: 'https://example.org/'.padEnd(LINK_URL_MAX_LENGTH, 'a'),
      }));
      await setLinks(account, links).expect(200);
      expect((await read(account)).body).toMatchObject({ ...changes, links });
    });
  });

  describe('profile', () => {
    it('describes a new portfolio', async () => {
      const response = await read(await createOwner());
      expect(response.body).toEqual(NEW_PROFILE);
    });

    it('changes only what is sent', async () => {
      const account = await createOwner();
      const changes = {
        displayName: 'Ada Lovelace',
        headline: { fr: 'Étudiante', en: 'Student' },
        bio: { fr: 'Ma bio', en: 'My bio' },
        about: { fr: 'Un.\n\nDeux.', en: 'One.' },
        location: 'Lyon',
        contactEmail: 'ada@example.org',
        defaultLocale: 'en',
      };
      const first = await patch(account, changes);
      expect(first.body).toEqual({ ...NEW_PROFILE, ...changes });
      const second = await patch(account, { bio: { fr: ' Nouvelle bio ' } });
      const expected = {
        ...NEW_PROFILE,
        ...changes,
        bio: { fr: 'Nouvelle bio', en: 'My bio' },
      };
      expect(second.body).toEqual(expected);
      expect((await read(account)).body).toEqual(expected);
    });

    it('stores a blank text as null', async () => {
      const account = await createOwner();
      await patch(account, {
        headline: { en: 'Student' },
        bio: { fr: 'Ma bio', en: 'My bio' },
        about: { fr: 'À propos' },
        location: 'Lyon',
        contactEmail: 'ada@example.org',
      }).expect(200);
      const response = await patch(account, {
        headline: { en: ' ' },
        bio: { fr: '', en: null },
        about: { fr: '\n' },
        location: '  ',
        contactEmail: '',
      });
      expect(response.body).toEqual(NEW_PROFILE);
      const [row] = await database.query<Record<string, unknown>[]>(
        'SELECT headline, bio IS NULL AS bio, about IS NULL AS about, location IS NULL AS location, contact_email IS NULL AS email FROM portfolios WHERE user_id = ?',
        [account.id],
      );
      expect(Number(row.bio)).toBe(1);
      expect(Number(row.about)).toBe(1);
      expect(Number(row.location)).toBe(1);
      expect(Number(row.email)).toBe(1);
      expect((await stored(account)).headline).toEqual({
        fr: 'Bienvenue sur mon portfolio',
      });
    });

    it('changes the default language only with a headline', async () => {
      const account = await createOwner();
      const refused = await patch(account, { defaultLocale: 'en' });
      expect(refused.body).toEqual({
        error: 'Headline is required in the default language',
        field: 'headline',
      });
      await patch(account, {
        defaultLocale: 'en',
        headline: { en: 'Student', fr: null },
      }).expect(200);
      await patch(account, { defaultLocale: 'fr' }).expect(400);
      expect(await stored(account)).toMatchObject({
        defaultLocale: 'en',
        headline: { en: 'Student' },
      });
    });

    it('keeps the headline rule under simultaneous changes', async () => {
      const account = await createOwner();
      for (let round = 0; round < ROUNDS; round += 1) {
        await patch(account, {
          defaultLocale: 'fr',
          headline: { fr: 'Étudiante', en: 'Student' },
        }).expect(200);
        const responses = await Promise.all([
          patch(account, { defaultLocale: 'en' }),
          patch(account, { headline: { en: null } }),
        ]);
        expect(responses.map(({ status }) => status).sort()).toEqual([
          200, 400,
        ]);
        const { headline, defaultLocale } = await stored(account);
        expect(headline[defaultLocale]).toBeTruthy();
      }
    });
  });

  describe('availability', () => {
    it('is replaced as a whole, then removed', async () => {
      const account = await createOwner();
      const availability = {
        lookingFor: 'internship',
        availableFrom: '2027-04-01',
        durationMonths: 3,
      };
      const set = await setAvailability(account, availability);
      expect(set.body).toMatchObject({ availability });
      await expect(stored(account)).resolves.toMatchObject(availability);

      const replaced = await setAvailability(account, {
        lookingFor: 'freelance',
      });
      expect(replaced.body).toMatchObject({
        availability: {
          lookingFor: 'freelance',
          availableFrom: null,
          durationMonths: null,
        },
      });

      await setAvailability(account, {
        ...availability,
        availableFrom: '2020-01-01',
      }).expect(200);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const removed = await api(
          'delete',
          '/api/portfolio/availability',
          account,
        );
        expect(removed.status).toBe(200);
        expect(removed.body).toMatchObject({ availability: null });
        await expect(stored(account)).resolves.toMatchObject({
          lookingFor: null,
          availableFrom: null,
          durationMonths: null,
        });
      }
    });
  });

  describe('links', () => {
    it('keeps the order it is given', async () => {
      const account = await createOwner();
      for (const links of [
        [GITHUB, LINKEDIN, WEBSITE],
        [WEBSITE, GITHUB, LINKEDIN],
        [LINKEDIN],
        [],
      ]) {
        const response = await setLinks(account, links);
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ links });
        expect((await read(account)).body).toMatchObject({ links });
        const rows = await storedLinks(account);
        expect(rows.map(({ url }) => url)).toEqual(links.map(({ url }) => url));
        expect(rows.map(({ position }) => position)).toEqual([...links.keys()]);
      }
    });

    it('stores the normalised address', async () => {
      const response = await setLinks(await createOwner(), [
        { ...GITHUB, url: 'https:GitHub.com/ada' },
      ]);
      expect(response.body).toMatchObject({ links: [GITHUB] });
    });

    it('keeps the old links when a replacement fails halfway', async () => {
      const account = await createOwner();
      await setLinks(account, [GITHUB, LINKEDIN]).expect(200);
      const before = await storedLinks(account);
      const repository = app.get<PortfolioRepository>('PortfoliosRepository');
      await expect(
        repository.replaceLinks(account.id, [
          { kind: 'website', label: 'Blog', url: 'https://example.org/' },
          { kind: 'website', label: 'Old', url: 'http://example.org/' },
        ]),
      ).rejects.toThrow('ck_links_https');
      await expect(storedLinks(account)).resolves.toEqual(before);
    });
  });

  describe.each(['signature', 'minimal'])(
    'hostile text in template %s',
    (template) => {
      const hostile = (name: string) => `${SCRIPT} ${name}`;

      it('is displayed as text', async () => {
        const account = await createOwner('ada', template);
        await patch(account, {
          displayName: hostile('displayName'),
          headline: {
            fr: hostile('headline.fr'),
            en: hostile('headline.en'),
          },
          bio: { fr: hostile('bio.fr'), en: hostile('bio.en') },
          about: { fr: hostile('about.fr'), en: hostile('about.en') },
          location: hostile('location'),
          contactEmail: 'ada@example.org',
        }).expect(200);
        await setLinks(account, [
          { ...WEBSITE, label: hostile('label') },
        ]).expect(200);
        await database.manager.update(
          Portfolio,
          { userId: account.id },
          { status: 'published' },
        );

        for (const [url, names] of [
          ['/ada', ['displayName', 'headline.fr', 'bio.fr', 'location']],
          ['/ada/about', ['displayName', 'about.fr']],
          ['/ada/contact', ['displayName', 'location', 'label']],
          ['/ada?lang=en', ['headline.en', 'bio.en']],
          ['/ada/about?lang=en', ['about.en']],
        ] as const) {
          const response = await request(app.getHttpServer())
            .get(url)
            .set('Host', 'localhost:3000');
          expect(response.status, url).toBe(200);
          expect(response.text, url).not.toContain('<script>');
          for (const name of names) {
            expect(response.text, url).toContain(`${ESCAPED_SCRIPT} ${name}`);
          }
        }
      });
    },
  );
});
