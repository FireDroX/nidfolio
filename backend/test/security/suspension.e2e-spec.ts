import { DailyView } from '../../src/portfolios/entities/daily-view.entity.js';
import { Portfolio } from '../../src/portfolios/entities/portfolio.entity.js';
import { SITEMAP_LIFETIME_MS } from '../../src/rendering/rendering.constants.js';
import { Template } from '../../src/templates/entities/template.entity.js';
import {
  openSecurityApp,
  PREVIEW,
  projectHost,
  type SecurityApp,
  type Site,
  SITE,
  SITE_HOST,
} from './support/security-app.js';

const PAGES = [
  '',
  '/about',
  '/projects',
  '/projects/game',
  '/projects/game/play',
  '/contact',
  '/achievements',
];
const LANGUAGES = ['fr', 'en'];
const NOBODY = 'nobody-here';
const UNKNOWN_PROJECT = 'a'.repeat(16);
const UNKNOWN_TOKEN = 'a'.repeat(43);
const REASON = 'Reported as a phishing page';
const VOLATILE = ['date', 'connection', 'keep-alive'];

interface Address {
  host: string;
  url: string;
  unknown: { host: string; url: string };
  destination?: string;
}

interface Preview {
  base: string;
  token: string;
  temporaryId: string;
}

function onSite(url: string, unknown: string): Address {
  return { host: SITE_HOST, url, unknown: { host: SITE_HOST, url: unknown } };
}

function files(publicId: string): Address[] {
  return ['/', '/game.js'].flatMap((url) =>
    [undefined, 'iframe', 'document'].map((destination) => ({
      host: projectHost(publicId),
      url,
      unknown: { host: projectHost(UNKNOWN_PROJECT), url },
      destination,
    })),
  );
}

function label({ host, url, destination }: Address): string {
  return `${host}${url} ${destination ?? ''}`.trim();
}

describe('a suspended portfolio', () => {
  let security: SecurityApp;
  let site: Site;
  let other: Site;
  let admin: { cookie: string };
  let previews: Preview[];
  let untouched: Preview;
  let addresses: Address[];
  let listedBefore: string[];
  const statusesBefore: string[] = [];
  const entityTags = new Map<string, string>();

  function request({ host, url, destination }: Address, entityTag?: string) {
    const test = security.open(url, host).buffer(true);
    if (destination) {
      void test.set('Sec-Fetch-Dest', destination);
    }
    return entityTag ? test.set('If-None-Match', entityTag) : test;
  }

  async function answer(address: Address, entityTag?: string) {
    const response = await request(address, entityTag);
    return {
      status: response.status,
      headers: Object.fromEntries(
        Object.entries(response.headers as Record<string, string>).filter(
          ([name]) =>
            !VOLATILE.includes(name) && !name.startsWith('x-ratelimit-'),
        ),
      ),
      body: response.text ?? String(response.body),
    };
  }

  async function createPreview(template: string): Promise<Preview> {
    const base = await security.createPreview(site, { template });
    const temporaryId = await security.playerId(base);
    return { base, token: base.split('/')[2], temporaryId };
  }

  function previewAddresses({ base, temporaryId }: Preview): Address[] {
    const unknown = `/_preview/${UNKNOWN_TOKEN}`;
    return [
      ...LANGUAGES.flatMap((language) =>
        PAGES.map((page) =>
          onSite(
            `${base}${page}?lang=${language}`,
            `${unknown}${page}?lang=${language}`,
          ),
        ),
      ),
      onSite(`${base}/assets/avatar`, `${unknown}/assets/avatar`),
      onSite(
        `${base}/assets/projects/${site.game}/image`,
        `${unknown}/assets/projects/${site.game}/image`,
      ),
      ...files(temporaryId),
    ];
  }

  function publicAddresses(templates: string[]): Address[] {
    const { username, game } = site;
    const pages = LANGUAGES.flatMap((language) =>
      PAGES.flatMap((page) =>
        ['', ...templates.map((slug) => `&template=${slug}`)].map((template) =>
          onSite(
            `/${username}${page}?lang=${language}${template}`,
            `/${NOBODY}${page}?lang=${language}${template}`,
          ),
        ),
      ),
    );
    const shared = LANGUAGES.flatMap((language) =>
      ['share.jpg', 'projects/game/share.jpg'].map((image) =>
        onSite(
          `/assets/portfolios/${username}/${image}?lang=${language}`,
          `/assets/portfolios/${NOBODY}/${image}?lang=${language}`,
        ),
      ),
    );
    return [
      ...pages,
      ...shared,
      onSite(
        `/assets/portfolios/${username}/avatar`,
        `/assets/portfolios/${NOBODY}/avatar`,
      ),
      onSite(
        `/assets/projects/${game}/image`,
        `/assets/projects/${UNKNOWN_PROJECT}/image`,
      ),
      ...files(game),
    ];
  }

  async function listed(): Promise<string[]> {
    const index = await security.open('/sitemap.xml').buffer(true).expect(200);
    const found: string[] = [];
    for (const [, file] of index.text.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const { text } = await security
        .open(new URL(file).pathname)
        .buffer(true)
        .expect(200);
      found.push(
        ...[...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
      );
    }
    return found;
  }

  function sendView(username: string) {
    return security.api('post', `/_views/${username}`, {
      host: SITE_HOST,
      origin: SITE,
    });
  }

  async function views(): Promise<number> {
    const rows = await security.database.manager.findBy(DailyView, {
      portfolioId: site.portfolioId,
    });
    return rows.reduce((total, row) => total + row.views, 0);
  }

  async function status(): Promise<string> {
    const row = await security.database.manager.findOneByOrFail(Portfolio, {
      id: site.portfolioId,
    });
    return row.status;
  }

  function suspension(): string {
    return `/api/admin/portfolios/${site.portfolioId}/suspension`;
  }

  async function answersNotOffline(
    checked: Address[],
  ): Promise<{ address: string; status: number }[]> {
    const answers = [];
    for (const address of checked) {
      const { status } = await request(address);
      answers.push({ address: label(address), status });
    }
    return answers.filter((given) => given.status !== 404);
  }

  beforeAll(async () => {
    security = await openSecurityApp();
    site = await security.createSite();
    other = await security.createSite();
    admin = await security.createAccount({ admin: true });
    await security.database.manager.update(Portfolio, site.portfolioId, {
      bio: { fr: 'Bonjour', en: 'Hello' },
      about: { fr: 'À propos', en: 'About' },
      contactEmail: 'student@example.org',
    });
    const templates = (await security.database.manager.find(Template)).map(
      ({ slug }) => slug,
    );
    previews = [];
    for (const template of templates.slice(0, 4)) {
      previews.push(await createPreview(template));
    }
    untouched = await createPreview(templates[0]);
    addresses = [
      ...publicAddresses(templates),
      ...previews.flatMap(previewAddresses),
    ];
    for (const address of addresses) {
      const response = await request(address);
      const redirected = address.destination === 'document';
      const preview = previews.some(
        ({ temporaryId }) => address.host === projectHost(temporaryId),
      );
      const expected = redirected ? (preview ? 404 : 302) : 200;
      if (response.status !== expected) {
        statusesBefore.push(`${label(address)}: ${response.status}`);
      }
      const { etag } = response.headers;
      if (etag) {
        entityTags.set(label(address), etag);
      }
    }
    await sendView(site.username).expect(204);
    listedBefore = await listed();
    await security
      .api('put', suspension(), { cookie: admin.cookie })
      .send({ reason: REASON })
      .expect(200);
  }, 60_000);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await security.close();
  });

  it('was served everywhere, counted and listed before its suspension', async () => {
    expect(statusesBefore).toEqual([]);
    expect(entityTags.size).toBeGreaterThan(0);
    expect(await views()).toBe(1);
    expect(listedBefore).toContain(`${SITE}/${site.username}`);
    expect(listedBefore).toContain(`${SITE}/${site.username}/projects/game`);
  });

  it('answers every page, image, preview and project file as an unknown address, revealing nothing', async () => {
    const { displayName } = await security.database.manager.findOneByOrFail(
      Portfolio,
      { id: site.portfolioId },
    );
    const secrets = [
      REASON,
      site.username,
      displayName,
      ...[...previews, untouched].flatMap(({ token, temporaryId }) => [
        token,
        temporaryId,
      ]),
    ];
    for (const address of addresses) {
      const unknown = await answer({ ...address, ...address.unknown });
      expect(unknown.status, label(address)).toBe(404);
      const entityTag = entityTags.get(label(address)) ?? '*';
      for (const tag of [undefined, entityTag]) {
        const received = await answer(address, tag);
        expect(received, label(address)).toEqual(unknown);
        const revealed = secrets.filter((secret) =>
          received.body.includes(secret),
        );
        expect(revealed, label(address)).toEqual([]);
      }
    }
  }, 60_000);

  it('counts no view of the suspended portfolio', async () => {
    await sendView(site.username).expect(204);
    expect(await views()).toBe(1);
  });

  it('lets its owner neither publish, unpublish nor preview it', async () => {
    const attempts = [
      ['put', '/api/portfolio/publication'],
      ['delete', '/api/portfolio/publication'],
      ['post', PREVIEW],
    ] as const;
    const answers: number[] = [];
    for (const [method, url] of attempts) {
      const response = await security
        .api(method, url, { cookie: site.cookie })
        .send({});
      answers.push(response.status);
    }
    expect(answers).toEqual([403, 403, 404]);
    expect(await status()).toBe('suspended');
  });

  it('leaves the sitemap within the hour, another portfolio staying listed', async () => {
    const later = Date.now() + SITEMAP_LIFETIME_MS;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    const found = await listed();
    expect(found.filter((url) => url.includes(site.username))).toEqual([]);
    expect(found).toContain(`${SITE}/${other.username}`);
    expect(found).toContain(`${SITE}/${other.username}/projects/game`);
  });

  it('leaves another portfolio online', async () => {
    for (const url of [
      `/${other.username}`,
      `/${other.username}/projects/game`,
      `/assets/portfolios/${other.username}/avatar`,
      `/assets/portfolios/${other.username}/share.jpg`,
      `/assets/projects/${other.game}/image`,
    ]) {
      await security.open(url).expect(200);
    }
    await security.open('/', projectHost(other.game)).expect(200);
  });

  it('comes back as a draft once lifted, still offline and without its old previews', async () => {
    await security
      .api('delete', suspension(), { cookie: admin.cookie })
      .expect(200);
    expect(await status()).toBe('draft');
    expect(
      await answersNotOffline([...addresses, ...previewAddresses(untouched)]),
    ).toEqual([]);
  }, 60_000);

  it('closes a live preview as soon as the database says suspended', async () => {
    const setStatus = (value: 'draft' | 'suspended') =>
      security.database.manager.update(Portfolio, site.portfolioId, {
        status: value,
      });
    await setStatus('draft');
    const preview = await createPreview('signature');
    await setStatus('suspended');
    expect(await answersNotOffline(previewAddresses(preview))).toEqual([]);
  });
});
