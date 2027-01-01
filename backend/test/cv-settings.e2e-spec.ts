import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { buffer } from 'node:stream/consumers';
import type { Readable } from 'node:stream';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { CvGeneratorService } from '../src/cv-documents/services/cv-generator.service.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { readCvPdf } from './support/cv.js';
import {
  FAKE_BUGSINK_DSN,
  FAKE_BUGSINK_URL,
  FakeBugsink,
} from './support/fake-bugsink.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { readZip } from './support/read-zip.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE_HOST = 'localhost:3000';
const ROUTE = '/api/portfolio/cv';
const PDF = `${ROUTE}/pdf`;
const PHONE = '+33 6 98 76 54 32';
const PHONE_DIGITS = /6\D{0,3}98\D{0,3}76\D{0,3}54\D{0,3}32/;
const NO_SETTINGS = {
  title: { fr: null, en: null },
  phone: null,
  projects: null,
};

interface Student {
  id: number;
  login: string;
  cookie: string;
}

interface Owner extends Student {
  portfolioId: number;
  username: string;
}

interface NewProject {
  published?: boolean;
  featured?: boolean;
  position: number;
}

describe('CV settings and PDF', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let github: FakeGithub;
  let bugsink: FakeBugsink;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.44.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    cookie?: string,
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function visit(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', SITE_HOST);
  }

  function binary(test: request.Test): request.Test {
    return test.buffer(true).parse((response, done) => {
      buffer(response as unknown as Readable).then(
        (body) => done(null, body),
        (error: Error) => done(error, null),
      );
    });
  }

  async function createStudent(): Promise<Student> {
    students += 1;
    const login = `cv-${students}`;
    const email = `cv-settings-${students}@example.org`;
    const cookie = await signIn(
      app,
      github,
      profile(4400 + students, login, email),
      nextIp(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, login, cookie };
  }

  async function createOwner(displayName = 'Chloé Lefèvre'): Promise<Owner> {
    const student = await createStudent();
    const username = `owner-${students}`;
    await api('post', '/api/portfolio', student.cookie)
      .send({ username, template: 'minimal', acceptsTerms: true })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: student.id },
    );
    await database.manager.update(Portfolio, portfolioId, {
      displayName,
      headline: { fr: 'Accroche française', en: 'English headline' },
      bio: { fr: 'Présentation seulement française' },
    });
    return { ...student, portfolioId, username };
  }

  async function addProject(
    { portfolioId }: Owner,
    name: string,
    { published = true, featured = false, position }: NewProject,
  ): Promise<string> {
    const publicId = createPublicId();
    await database.manager.insert(Project, {
      publicId,
      portfolioId,
      slug: name.toLowerCase(),
      source: 'link',
      name,
      description: { fr: `Description ${name}` },
      stack: [],
      contributors: [],
      demoUrl: `https://example.org/${name.toLowerCase()}`,
      published,
      featured,
      position,
    });
    return publicId;
  }

  async function addProjects(owner: Owner, names: string[]) {
    const ids: string[] = [];
    for (const [position, name] of names.entries()) {
      ids.push(await addProject(owner, name, { position }));
    }
    return ids;
  }

  function replace({ cookie }: Student, changes: object = {}): request.Test {
    return api('put', ROUTE, cookie).send({
      title: { fr: null },
      phone: null,
      projects: null,
      ...changes,
    });
  }

  async function settingsOf({ cookie }: Student): Promise<unknown> {
    return (await api('get', ROUTE, cookie).expect(200)).body;
  }

  async function publish({ cookie }: Student): Promise<void> {
    await api('put', '/api/portfolio/publication', cookie).expect(200);
  }

  async function generate({ cookie }: Student, lang = 'fr') {
    const response = await binary(
      api('get', `${PDF}?lang=${lang}`, cookie),
    ).expect(200);
    return { response, cv: await readCvPdf(response.body as Buffer) };
  }

  async function projectsOnCv(owner: Owner, names: string[]) {
    const { cv } = await generate(owner);
    return names
      .filter((name) => cv.text.includes(name))
      .sort(
        (first, second) => cv.text.indexOf(first) - cv.text.indexOf(second),
      );
  }

  async function storedSettings({ portfolioId }: Owner) {
    const { cvSettings } = await database.manager.findOneOrFail(Portfolio, {
      select: { id: true, cvSettings: true },
      where: { id: portfolioId },
    });
    return cvSettings;
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    app = await createTestApp({
      origins: {},
      trustProxyHops: 1,
      bugsinkDsn: FAKE_BUGSINK_DSN,
    });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    bugsink = new FakeBugsink();
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url === FAKE_BUGSINK_URL ? bugsink.fetch(init) : github.fetch(url, init),
    );
    await database.manager.deleteAll(User);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  it.each([
    ['get', ROUTE],
    ['put', ROUTE],
    ['get', `${PDF}?lang=fr`],
  ] as const)('requires a session on %s %s', async (method, url) => {
    for (const cookie of [undefined, 'accessToken=forged']) {
      const response = await api(method, url, cookie).send(
        method === 'put' ? NO_SETTINGS : undefined,
      );
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('answers 404 without a portfolio', async () => {
    const student = await createStudent();
    for (const response of [
      await api('get', ROUTE, student.cookie),
      await replace(student),
      await api('get', `${PDF}?lang=fr`, student.cookie),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Portfolio not found' });
    }
  });

  it('gives the defaults, then what was saved, for the whole of the settings', async () => {
    const owner = await createOwner();
    const [first, second] = await addProjects(owner, ['Alpha', 'Bravo']);
    const defaults = await api('get', ROUTE, owner.cookie).expect(200);
    expect(defaults.body).toStrictEqual(NO_SETTINGS);
    expect(defaults.headers['cache-control']).toBe('no-store');

    const saved = {
      title: { fr: 'Développeuse web', en: 'Web developer' },
      phone: PHONE,
      projects: [second, first],
    };
    const answer = await replace(owner, {
      title: { fr: '  Développeuse web ', en: 'Web developer' },
      phone: ' +33\u00a06 98 76  54 32\u200b ',
      projects: [second, first],
    }).expect(200);
    expect(answer.body).toStrictEqual(saved);
    expect(await settingsOf(owner)).toStrictEqual(saved);

    await replace(owner, { title: { en: 'Only English' } }).expect(200);
    expect(await settingsOf(owner)).toStrictEqual({
      title: { fr: null, en: 'Only English' },
      phone: null,
      projects: null,
    });
  });

  it.each<[string, object, string]>([
    ['an unknown field', { accent: '#80674d' }, 'accent'],
    ['a title that is too long', { title: { fr: 'a'.repeat(161) } }, 'title'],
    ['an unknown language', { title: { de: 'Titel' } }, 'de'],
    ['a title without a language', { title: {} }, 'title'],
    ['a phone that is too long', { phone: '1'.repeat(31) }, 'phone'],
    ['a phone with letters', { phone: 'call me 0612345678' }, 'phone'],
    ['a phone with too few digits', { phone: '12 34' }, 'phone'],
    [
      'seven projects',
      { projects: Array.from({ length: 7 }, () => createPublicId()) },
      'projects',
    ],
    [
      'a project twice',
      { projects: ['a'.repeat(16), 'a'.repeat(16)] },
      'projects',
    ],
    ['a numeric identifier', { projects: [1] }, 'projects'],
    ['a malformed identifier', { projects: ['../x'] }, 'projects'],
    ['an unknown project', { projects: ['a'.repeat(16)] }, 'projects'],
  ])('refuses %s, saving nothing', async (_case, changes, field) => {
    const owner = await createOwner();
    const response = await replace(owner, changes).expect(400);
    expect((response.body as { field: string }).field).toBe(field);
    expect(await storedSettings(owner)).toBeNull();
  });

  it.each(['title', 'phone', 'projects'])(
    'refuses settings without %s',
    async (field) => {
      const owner = await createOwner();
      const response = await api('put', ROUTE, owner.cookie)
        .send({ ...NO_SETTINGS, [field]: undefined })
        .expect(400);
      expect(response.body).toMatchObject({ field });
      expect(await storedSettings(owner)).toBeNull();
    },
  );

  it('accepts six projects, and a phone of thirty characters', async () => {
    const owner = await createOwner();
    const ids = await addProjects(owner, [
      'Alpha',
      'Bravo',
      'Charlie',
      'Delta',
      'Echo',
      'Foxtrot',
    ]);
    await replace(owner, {
      phone: '(+33) 6 - 98 - 76 - 54 - 32 . ',
      projects: ids,
    }).expect(200);
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];
    await expect(projectsOnCv(owner, names)).resolves.toEqual(names);
  });

  it('sends a PDF made on request, named and never stored', async () => {
    const owner = await createOwner();
    const files = await storage.listKeys('');
    const { response, cv } = await generate(owner);
    expect(response.headers).toMatchObject({
      'content-type': 'application/pdf',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-disposition': 'inline; filename="cv-chloe-lefevre.pdf"',
    });
    expect(JSON.parse(response.headers['x-cv-omissions'])).toStrictEqual({
      experiences: 0,
      educations: 0,
      projects: 0,
      skillCategories: 0,
      skills: 0,
      shortenedDescriptions: 0,
      characters: 0,
    });
    expect(cv.title).toBe('CV – Chloé Lefèvre');
    await expect(storage.listKeys('')).resolves.toEqual(files);
  });

  it('counts the characters it could not write, without repeating them', async () => {
    const owner = await createOwner('Игорь 🚀');
    const { response } = await generate(owner);
    expect(response.headers['content-disposition']).toBe(
      `inline; filename="cv-${owner.username}.pdf"`,
    );
    const omissions = JSON.parse(response.headers['x-cv-omissions']) as {
      characters: number;
    };
    expect(omissions.characters).toBeGreaterThan(0);
  });

  it.each(['draft', 'published', 'suspended'] as const)(
    'generates the CV of a %s portfolio',
    async (status) => {
      const owner = await createOwner();
      await database.manager.update(Portfolio, owner.portfolioId, { status });
      const { cv } = await generate(owner);
      expect(cv.text).toContain('Accroche française');
    },
  );

  it('writes the language asked for, falling back on the default one', async () => {
    const owner = await createOwner();
    await replace(owner, { title: { fr: 'Titre choisi' } }).expect(200);

    const french = (await generate(owner, 'fr')).cv;
    expect(french.language).toBe('fr-FR');
    expect(french.text).toContain('Titre choisi');
    expect(french.text).not.toContain('Accroche française');

    const english = (await generate(owner, 'en')).cv;
    expect(english.language).toBe('en-GB');
    expect(english.text).toContain('Titre choisi');
    expect(english.text).toContain('Présentation seulement française');

    await replace(owner).expect(200);
    const headline = (await generate(owner, 'en')).cv;
    expect(headline.text).toContain('English headline');
  });

  it.each([
    ['', 'lang'],
    ['?lang=', 'lang'],
    ['?lang=de', 'lang'],
    ['?lang=FR', 'lang'],
    ['?lang=fr&lang=en', 'lang'],
    ['?lang=fr&template=minimal', 'template'],
  ])('refuses the query %j', async (query, field) => {
    const owner = await createOwner();
    const response = await api('get', `${PDF}${query}`, owner.cookie);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ field });
  });

  it('takes four published projects by default, featured ones first', async () => {
    const owner = await createOwner();
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];
    await addProject(owner, 'Alpha', { position: 0 });
    await addProject(owner, 'Bravo', { position: 1, published: false });
    await addProject(owner, 'Charlie', { position: 2 });
    await addProject(owner, 'Delta', { position: 3, featured: true });
    await addProject(owner, 'Echo', { position: 4 });
    await addProject(owner, 'Foxtrot', { position: 5 });
    await expect(projectsOnCv(owner, names)).resolves.toEqual([
      'Delta',
      'Alpha',
      'Charlie',
      'Echo',
    ]);
  });

  it('keeps the chosen projects in their order, and none when none is chosen', async () => {
    const owner = await createOwner();
    const names = ['Alpha', 'Bravo', 'Charlie'];
    const [alpha, , charlie] = await addProjects(owner, names);
    await replace(owner, { projects: [charlie, alpha] }).expect(200);
    await expect(projectsOnCv(owner, names)).resolves.toEqual([
      'Charlie',
      'Alpha',
    ]);

    await replace(owner, { projects: [] }).expect(200);
    await expect(projectsOnCv(owner, names)).resolves.toEqual([]);
  });

  it('leaves out a chosen project once it is hidden or deleted', async () => {
    const owner = await createOwner();
    const names = ['Alpha', 'Bravo', 'Charlie'];
    const ids = await addProjects(owner, names);
    const [alpha, bravo, charlie] = ids;
    await replace(owner, { projects: ids }).expect(200);
    await api('patch', `/api/portfolio/projects/${alpha}`, owner.cookie)
      .send({ published: false })
      .expect(200);
    await api('delete', `/api/portfolio/projects/${bravo}`, owner.cookie)
      .send()
      .expect(204);

    await expect(projectsOnCv(owner, names)).resolves.toEqual(['Charlie']);
    const read = (await settingsOf(owner)) as { projects: string[] };
    expect(read.projects).toEqual([charlie]);
    await replace(owner, { projects: [alpha] }).expect(400);
    await replace(owner, { projects: [bravo] }).expect(400);

    await api('patch', `/api/portfolio/projects/${alpha}`, owner.cookie)
      .send({ published: true })
      .expect(200);
    await expect(projectsOnCv(owner, names)).resolves.toEqual([
      'Alpha',
      'Charlie',
    ]);
    await replace(owner, read).expect(200);
    await expect(projectsOnCv(owner, names)).resolves.toEqual(['Charlie']);
  });

  it('gives each account its own settings and CV, never a project of another', async () => {
    const owner = await createOwner();
    const other = await createOwner('Autre Personne');
    const [secret] = await addProjects(owner, ['Secret']);
    await replace(owner, { phone: PHONE, projects: [secret] }).expect(200);

    expect(await settingsOf(other)).toStrictEqual(NO_SETTINGS);
    const hidden = await addProject(other, 'Masked', {
      position: 0,
      published: false,
    });
    const answers = [];
    for (const publicId of [secret, hidden, createPublicId()]) {
      const response = await replace(other, { projects: [publicId] });
      answers.push([response.status, response.body as unknown]);
    }
    const refused = [400, { error: 'Invalid field', field: 'projects' }];
    expect(answers).toEqual([refused, refused, refused]);
    expect(await storedSettings(other)).toBeNull();

    const { cv } = await generate(other);
    expect(cv.text).toContain('Autre Personne');
    expect(cv.text).not.toContain('Secret');
    expect(cv.text).not.toMatch(PHONE_DIGITS);
    expect(await storedSettings(owner)).toMatchObject({
      phone: PHONE,
      projects: [secret],
    });
  });

  it('keeps the phone off the portfolio, the previews and the rest of the API', async () => {
    const owner = await createOwner();
    await addProjects(owner, ['Alpha']);
    await replace(owner, { phone: PHONE }).expect(200);
    await publish(owner);
    const { cv } = await generate(owner);
    expect(cv.text).toContain(PHONE);

    const preview = await api('post', '/api/portfolio/preview', owner.cookie)
      .send({})
      .expect(201);
    const previewPath = new URL((preview.body as { url: string }).url).pathname;
    const answers: request.Response[] = [];
    for (const base of [`/${owner.username}`, previewPath]) {
      for (const page of [
        '',
        '/about',
        '/projects',
        '/projects/alpha',
        '/contact',
      ]) {
        answers.push(await visit(`${base}${page}`));
      }
    }
    for (const url of ['/api/portfolio', '/api/portfolio/profile']) {
      answers.push(await api('get', url, owner.cookie));
    }
    for (const { status, text } of answers) {
      expect(status).toBe(200);
      expect(text).not.toMatch(PHONE_DIGITS);
    }
  });

  it('keeps the phone out of the answer, the logs and Bugsink when a generation fails', async () => {
    const owner = await createOwner();
    await replace(owner, { phone: PHONE }).expect(200);
    const logged: unknown[][] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((...args) => {
        logged.push(args);
      });
    }
    const failing = vi
      .spyOn(app.get(CvGeneratorService), 'generate')
      .mockRejectedValue(new Error(`Could not write ${PHONE}`));

    const response = await api('get', `${PDF}?lang=fr`, owner.cookie);

    expect(failing).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ phone: PHONE }),
    );
    expect(response.status).toBe(500);
    expect(response.body).toStrictEqual({ error: 'Internal server error' });
    await expect.poll(() => bugsink.requests.length).toBe(1);
    expect(logged).not.toEqual([]);
    expect(JSON.stringify(logged)).not.toMatch(PHONE_DIGITS);
    expect(bugsink.requests[0].body).not.toMatch(PHONE_DIGITS);
  });

  it('is part of the account export, and goes with the account', async () => {
    const owner = await createOwner();
    const [alpha] = await addProjects(owner, ['Alpha']);
    const exported = async () => {
      const response = await binary(
        api('get', '/api/account/export', owner.cookie),
      ).expect(200);
      const entries = await readZip(response.body as Buffer);
      return (
        JSON.parse(entries.get('data.json')!.toString()) as {
          portfolio: { cvSettings: unknown };
        }
      ).portfolio.cvSettings;
    };
    await expect(exported()).resolves.toBeNull();
    const settings = { title: { fr: 'Titre' }, phone: PHONE };
    await replace(owner, { ...settings, projects: [alpha] }).expect(200);
    await expect(exported()).resolves.toStrictEqual({
      ...settings,
      projects: [alpha],
    });

    await api('delete', '/api/account', owner.cookie)
      .send({ confirmation: owner.username })
      .expect(204);
    await expect(
      database.manager.countBy(Portfolio, { id: owner.portfolioId }),
    ).resolves.toBe(0);
    const rows: unknown[] = await database.query(
      'SELECT id FROM portfolios WHERE cv_settings IS NOT NULL',
    );
    expect(rows).toEqual([]);
  });
});
