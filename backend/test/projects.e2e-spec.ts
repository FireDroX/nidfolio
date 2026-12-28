import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { ProjectResponseDto } from '../src/projects/dto/project-response.dto.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { projectFolder } from '../src/projects/project-folder.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const PROJECTS = '/api/portfolio/projects';
const ORDER = `${PROJECTS}/order`;
const QUOTA = `${PROJECTS}/quota`;
const PARALLEL = 10;
const ROUNDS = 5;
const PLATFORM_SCRIPT =
  /<script type="module" src="\/assets\/platform\/[\w-]+\.js\?v=\w+"><\/script>/g;

const LINK = {
  source: 'link',
  name: 'Orbite',
  demoUrl: 'https://example.com/orbite',
};
const NOT_FOUND = { error: 'Project not found' };
const NO_PORTFOLIO = { error: 'Portfolio not found' };
const LIMIT = { error: 'Project limit reached' };
const SLUG_TAKEN = { error: 'Slug already used', field: 'slug' };
const BAD_ORDER = { error: 'Invalid field', field: 'projects' };

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

describe('the projects of an account', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let plans: Plan[];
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

  function visit(url: string, host = 'localhost:3000'): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', host);
  }

  async function signUp(): Promise<Account> {
    accounts += 1;
    const email = `projects-${accounts}@example.org`;
    const username = `student-${accounts}`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, username, email),
      `10.1.${Math.floor(accounts / 250)}.${accounts % 250}`,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, username, cookie, portfolioId: 0 };
  }

  async function createAccount(): Promise<Account> {
    const account = await signUp();
    await api('post', '/api/portfolio', account)
      .send({
        username: account.username,
        template: 'minimal',
        acceptsTerms: true,
      })
      .expect(201);
    const { id } = await database.manager.findOneByOrFail(Portfolio, {
      userId: account.id,
    });
    return { ...account, portfolioId: id };
  }

  function create(account: Account, body: object = {}): request.Test {
    return api('post', PROJECTS, account).send({ ...LINK, ...body });
  }

  async function add(
    account: Account,
    body: object = {},
  ): Promise<ProjectResponseDto> {
    const response = await create(account, body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as ProjectResponseDto;
  }

  async function addNamed(
    account: Account,
    ...names: string[]
  ): Promise<ProjectResponseDto[]> {
    const added: ProjectResponseDto[] = [];
    for (const name of names) {
      added.push(await add(account, { name }));
    }
    return added;
  }

  async function list(account: Account): Promise<ProjectResponseDto[]> {
    const response = await api('get', PROJECTS, account);
    expect(response.status).toBe(200);
    return response.body as ProjectResponseDto[];
  }

  function order(account: Account, projects: unknown): request.Test {
    return api('put', ORDER, account).send({ projects });
  }

  function publish(account: Account) {
    return database.manager.update(Portfolio, account.portfolioId, {
      status: 'published',
    });
  }

  function countOf(account: Account) {
    return database.manager.countBy(Project, {
      portfolioId: account.portfolioId,
    });
  }

  function limitFreePlan(maxProjects: number | null) {
    return database.manager.update(Plan, { code: 'free' }, { maxProjects });
  }

  async function storeFiles(account: Account, publicId: string) {
    const folder = projectFolder(account.portfolioId, publicId);
    const imageKey = `${folder}/image-1.png`;
    const bundleKey = `${folder}/bundle-1`;
    await storage.upload(imageKey, Buffer.from('png'), 'image/png');
    await storage.upload(
      `${bundleKey}/index.html`,
      Buffer.from('<title>Game</title>'),
      'text/html',
    );
    await storage.upload(
      `${bundleKey}/js/game.js`,
      Buffer.from('1;'),
      'text/javascript',
    );
    await database.manager.update(
      Project,
      { publicId },
      { imageKey, bundleKey },
    );
    return { folder, imageKey, bundleKey };
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    plans = await database.manager.find(Plan);
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const { code, maxProjects } of plans) {
      await database.manager.update(Plan, { code }, { maxProjects });
    }
  });

  afterAll(async () => {
    await storage.deleteMany(await storage.listKeys('portfolios/'));
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
  });

  const routes = [
    ['get', PROJECTS],
    ['get', QUOTA],
    ['get', `${PROJECTS}/abcdefgh12345678`],
    ['post', PROJECTS],
    ['patch', `${PROJECTS}/abcdefgh12345678`],
    ['put', ORDER],
    ['delete', `${PROJECTS}/abcdefgh12345678`],
  ] as const;

  it.each(routes)('requires a session on %s %s', async (method, path) => {
    const forged = { cookie: 'accessToken=forged' } as Account;
    for (const account of [undefined, forged]) {
      const response = await api(method, path, account);
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('answers 404 to an account without a portfolio', async () => {
    const account = await signUp();
    for (const [method, path] of routes) {
      const body = { put: { projects: [] }, patch: { name: 'x' } };
      const response = await api(method, path, account).send(
        method === 'put' || method === 'patch' ? body[method] : LINK,
      );
      expect(response.status, `${method} ${path}`).toBe(404);
      expect(response.body).toEqual(NO_PORTFOLIO);
    }
  });

  it('creates, reads, changes, orders and deletes a project', async () => {
    const account = await createAccount();
    const created = await create(account, {
      name: '  Orbite  ',
      description: { fr: 'Un jeu.\n\nEn orbite.', en: 'A game.' },
      type: 'game',
      stack: [' JavaScript '],
      contributors: [' Ada '],
      repoUrl: 'https://github.com/ada/orbite',
      featured: true,
    });
    expect(created.status).toBe(201);
    const project = created.body as ProjectResponseDto;
    expect(project).toEqual({
      publicId: expect.stringMatching(/^[a-z0-9]{16}$/) as string,
      slug: 'orbite',
      name: 'Orbite',
      description: { fr: 'Un jeu.\n\nEn orbite.', en: 'A game.' },
      type: 'game',
      source: 'link',
      stack: ['JavaScript'],
      contributors: ['Ada'],
      repoUrl: 'https://github.com/ada/orbite',
      demoUrl: LINK.demoUrl,
      url: `http://localhost:3000/${account.username}/projects/orbite`,
      playable: false,
      imageVersion: null,
      published: true,
      featured: true,
      createdAt: expect.any(String) as string,
      updatedAt: expect.any(String) as string,
    });
    const path = `${PROJECTS}/${project.publicId}`;

    const read = await api('get', path, account);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(project);

    const updated = await api('patch', path, account).send({
      name: ' Orbite 2 ',
      type: null,
      repoUrl: null,
      stack: [],
      published: false,
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      name: 'Orbite 2',
      slug: 'orbite',
      type: null,
      repoUrl: null,
      stack: [],
      contributors: ['Ada'],
      published: false,
      featured: true,
    });

    const second = await add(account, { name: 'Second' });
    expect(second).toMatchObject({
      description: {},
      type: null,
      published: true,
      featured: false,
    });
    expect((await list(account)).map(({ slug }) => slug)).toEqual([
      'orbite',
      'second',
    ]);
    const reordered = await order(account, [second.publicId, project.publicId]);
    expect(reordered.status).toBe(200);
    expect(reordered.body).toMatchObject([
      { slug: 'second' },
      { slug: 'orbite' },
    ]);
    expect(await list(account)).toEqual(reordered.body);

    const deleted = await api('delete', path, account);
    expect(deleted.status).toBe(204);
    expect((await api('get', path, account)).status).toBe(404);
    expect(await list(account)).toMatchObject([{ slug: 'second' }]);
    for (const response of [created, read, updated, reordered, deleted]) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('places a new project after the last one', async () => {
    const account = await createAccount();
    const [first] = await addNamed(account, 'a', 'b', 'c');
    await api('delete', `${PROJECTS}/${first.publicId}`, account).expect(204);
    await add(account, { name: 'd' });
    expect((await list(account)).map(({ slug }) => slug)).toEqual([
      'b',
      'c',
      'd',
    ]);
  });

  it('accepts every field at its limit', async () => {
    const address = `https://example.com/${'a'.repeat(480)}`;
    const body = {
      name: '🚀'.repeat(120),
      slug: 'a'.repeat(60),
      description: { fr: '🚀'.repeat(5000), en: 'b'.repeat(5000) },
      stack: Array<string>(20).fill('s'.repeat(40)),
      contributors: Array<string>(20).fill('c'.repeat(80)),
      repoUrl: address,
      demoUrl: address,
    };
    await expect(add(await createAccount(), body)).resolves.toMatchObject(body);
  });

  const refusedFields: [object, string][] = [
    [{ name: '' }, 'name'],
    [{ name: '   ' }, 'name'],
    [{ name: 'a'.repeat(121) }, 'name'],
    [{ name: 'a\nb' }, 'name'],
    [{ name: 'a\u0000' }, 'name'],
    [{ name: '\ud800' }, 'name'],
    [{ name: 12 }, 'name'],
    [{ slug: '' }, 'slug'],
    [{ slug: 'Orbite' }, 'slug'],
    [{ slug: '-a' }, 'slug'],
    [{ slug: 'a-' }, 'slug'],
    [{ slug: 'a b' }, 'slug'],
    [{ slug: 'é' }, 'slug'],
    [{ slug: 'a\n' }, 'slug'],
    [{ slug: 'a'.repeat(61) }, 'slug'],
    [{ description: 'text' }, 'description'],
    [{ description: null }, 'description'],
    [{ description: { de: 'x' } }, 'de'],
    [{ description: { fr: 1 } }, 'description'],
    [{ description: { fr: 'a'.repeat(5001) } }, 'description'],
    [{ description: { en: 'a\ud800' } }, 'description'],
    [{ type: 'movie' }, 'type'],
    [{ type: '' }, 'type'],
    [{ stack: 'React' }, 'stack'],
    [{ stack: [''] }, 'stack'],
    [{ stack: ['  '] }, 'stack'],
    [{ stack: ['a\tb'] }, 'stack'],
    [{ stack: ['a'.repeat(41)] }, 'stack'],
    [{ stack: Array<string>(21).fill('a') }, 'stack'],
    [{ contributors: [1] }, 'contributors'],
    [{ contributors: ['a'.repeat(81)] }, 'contributors'],
    [{ contributors: Array<string>(21).fill('a') }, 'contributors'],
    [{ demoUrl: 'http://example.com' }, 'demoUrl'],
    [{ demoUrl: 'javascript:alert(1)' }, 'demoUrl'],
    [{ demoUrl: 'HTTPS://example.com' }, 'demoUrl'],
    [{ demoUrl: 'https://user:secret@example.com' }, 'demoUrl'],
    [{ demoUrl: 'https://exa mple.com' }, 'demoUrl'],
    [{ demoUrl: 'https://example.com\\evil' }, 'demoUrl'],
    [{ demoUrl: 'https://' }, 'demoUrl'],
    [{ demoUrl: `https://example.com/${'a'.repeat(481)}` }, 'demoUrl'],
    [{ demoUrl: null }, 'demoUrl'],
    [{ repoUrl: 'http://example.com' }, 'repoUrl'],
    [{ repoUrl: 'https://user@example.com' }, 'repoUrl'],
    [{ repoUrl: '' }, 'repoUrl'],
    [{ published: 'true' }, 'published'],
    [{ featured: 1 }, 'featured'],
    [{ publicId: 'abcdefgh12345678' }, 'publicId'],
    [{ position: 0 }, 'position'],
    [{ portfolioId: 1 }, 'portfolioId'],
    [{ imageKey: 'portfolios/1/avatar.png' }, 'imageKey'],
    [{ bundleKey: 'portfolios/1' }, 'bundleKey'],
    [{ githubRepoId: '1' }, 'githubRepoId'],
  ];

  it('refuses an invalid field on creation and on change', async () => {
    const account = await createAccount();
    const project = await add(account, { name: 'Kept' });
    const path = `${PROJECTS}/${project.publicId}`;
    for (const [body, field] of refusedFields) {
      for (const response of [
        await create(account, body),
        await api('patch', path, account).send(body),
      ]) {
        expect(response.status, JSON.stringify(body)).toBe(400);
        expect(response.body, JSON.stringify(body)).toMatchObject({ field });
      }
    }
    expect(await list(account)).toEqual([project]);
  });

  it.each([
    [{ source: 'static' }, 'source'],
    [{ source: 'github' }, 'source'],
    [{ source: undefined }, 'source'],
    [{ name: undefined }, 'name'],
    [{ demoUrl: undefined }, 'demoUrl'],
  ])('refuses to create with %j', async (body, field) => {
    const account = await createAccount();
    const response = await create(account, body);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ field });
    expect(await countOf(account)).toBe(0);
  });

  it('refuses to change the source or to change nothing', async () => {
    const account = await createAccount();
    const { publicId } = await add(account);
    const path = `${PROJECTS}/${publicId}`;
    const source = await api('patch', path, account).send({ source: 'link' });
    expect(source.status).toBe(400);
    expect(source.body).toEqual({ error: 'Unknown field', field: 'source' });
    for (const body of [{}, [], undefined]) {
      const response = await api('patch', path, account).send(body);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid request' });
    }
  });

  describe('slug', () => {
    it('comes from the name and can be changed', async () => {
      const account = await createAccount();
      const accented = await add(account, { name: 'Éditeur de Cœurs !' });
      expect(accented.slug).toBe('editeur-de-coeurs');
      const japanese = [
        await add(account, { name: 'ゲーム' }),
        await add(account, { name: 'ゲーム' }),
      ];
      for (const { slug, publicId } of japanese) {
        expect(slug).toBe(`project-${publicId.slice(0, 8)}`);
      }
      const changed = await api(
        'patch',
        `${PROJECTS}/${accented.publicId}`,
        account,
      ).send({ slug: 'editor' });
      expect(changed.status).toBe(200);
      expect(changed.body).toMatchObject({
        slug: 'editor',
        url: `http://localhost:3000/${account.username}/projects/editor`,
      });
    });

    it('is unique in a portfolio, on creation and on change', async () => {
      const [owner, other] = [await createAccount(), await createAccount()];
      await add(owner);
      const second = await add(owner, { name: 'Second' });
      for (const body of [{}, { name: 'x', slug: 'orbite' }]) {
        const response = await create(owner, body);
        expect(response.status).toBe(409);
        expect(response.body).toEqual(SLUG_TAKEN);
      }
      const path = `${PROJECTS}/${second.publicId}`;
      const renamed = await api('patch', path, owner).send({ slug: 'orbite' });
      expect(renamed.status).toBe(409);
      expect(renamed.body).toEqual(SLUG_TAKEN);
      await api('patch', path, owner).send({ slug: 'second' }).expect(200);
      expect((await list(owner)).map(({ slug }) => slug)).toEqual([
        'orbite',
        'second',
      ]);
      await expect(add(other)).resolves.toMatchObject({ slug: 'orbite' });
    });
  });

  describe('plan limit', () => {
    it('is told to the account, as its plan sets it', async () => {
      const account = await createAccount();
      for (const maxProjects of [5, 2, null]) {
        await limitFreePlan(maxProjects);
        const response = await api('get', QUOTA, account).expect(200);
        expect(response.body).toStrictEqual({
          maxProjects,
          maxBundleBytes: 50 * 1024 * 1024,
          maxStorageBytes: 100 * 1024 * 1024,
          usedStorageBytes: 0,
        });
      }
    });

    it('counts hidden projects and frees a place on deletion', async () => {
      const account = await createAccount();
      const projects = await addNamed(account, 'a', 'b', 'c', 'd');
      await add(account, { name: 'hidden', published: false });
      const refused = await create(account, { name: 'f' });
      expect(refused.status).toBe(409);
      expect(refused.body).toEqual(LIMIT);
      expect(await countOf(account)).toBe(5);
      await api('delete', `${PROJECTS}/${projects[0].publicId}`, account);
      await add(account, { name: 'f' });
    });

    it('is read from the plan of the account', async () => {
      const account = await createAccount();
      await limitFreePlan(1);
      await add(account, { name: 'a' });
      await create(account, { name: 'b' }).expect(409);
      await limitFreePlan(2);
      await add(account, { name: 'b' });
      await limitFreePlan(0);
      await create(account, { name: 'c' }).expect(409);
      await database.manager.update(User, account.id, { plan: 'pro' });
      await add(account, { name: 'c' });
    });

    it('does not limit a pro account', async () => {
      const account = await createAccount();
      await database.manager.update(User, account.id, { plan: 'pro' });
      await addNamed(account, 'a', 'b', 'c', 'd', 'e', 'f', 'g');
      expect(await countOf(account)).toBe(7);
    });

    it('does not exist when the plan says NULL', async () => {
      const account = await createAccount();
      await limitFreePlan(null);
      await addNamed(account, 'a', 'b', 'c', 'd', 'e', 'f', 'g');
      expect(await countOf(account)).toBe(7);
    });

    it('lets only one of simultaneous creations take the last place', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const account = await createAccount();
        await addNamed(account, 'a', 'b', 'c', 'd');
        const responses = await Promise.all(
          Array.from({ length: PARALLEL }, (_, index) =>
            create(account, { name: `last-${index}` }),
          ),
        );
        const statuses = responses.map(({ status }) => status).sort();
        expect(statuses).toEqual([
          201,
          ...Array<number>(PARALLEL - 1).fill(409),
        ]);
        for (const { status, body } of responses) {
          if (status === 409) {
            expect(body).toEqual(LIMIT);
          }
        }
        expect(await countOf(account)).toBe(5);
      }
    });
  });

  it("answers 404 about another account's project and leaves it alone", async () => {
    const [owner, intruder] = [await createAccount(), await createAccount()];
    const project = await add(owner);
    const attempts = [
      project.publicId,
      'aaaaaaaaaaaaaaaa',
      'not-an-identifier',
      '%C3%A9'.repeat(16),
    ];
    for (const publicId of attempts) {
      const path = `${PROJECTS}/${publicId}`;
      for (const response of [
        await api('get', path, intruder),
        await api('patch', path, intruder).send({ name: 'Stolen' }),
        await api('patch', path, intruder).send({ demoUrl: null }),
        await api('delete', path, intruder),
      ]) {
        expect(response.status, publicId).toBe(404);
        expect(response.body).toEqual(NOT_FOUND);
      }
    }
    expect(await list(intruder)).toEqual([]);
    expect(await list(owner)).toEqual([project]);
  });

  it('refuses an order that is not exactly the own projects', async () => {
    const [owner, other] = [await createAccount(), await createAccount()];
    const [a, b, c] = (await addNamed(owner, 'a', 'b', 'c')).map(
      ({ publicId }) => publicId,
    );
    const foreign = (await add(other)).publicId;
    const before = await list(owner);
    for (const projects of [
      [c, b, foreign],
      [c, b, a, foreign],
      [c, b, 'aaaaaaaaaaaaaaaa'],
      [c, b],
      [c, b, b],
      [c, b, a, a],
      [],
    ]) {
      const response = await order(owner, projects);
      expect(response.status, projects.join()).toBe(400);
      expect(response.body).toEqual(BAD_ORDER);
    }
    for (const projects of [undefined, 'abc', [1], ['a'.repeat(17)]]) {
      const response = await order(owner, projects);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ field: 'projects' });
    }
    expect(await list(owner)).toEqual(before);
    expect(await list(other)).toMatchObject([{ publicId: foreign }]);
  });

  it('hides the page, image and files of a project on the next request', async () => {
    const account = await createAccount();
    const { publicId } = await add(account);
    await publish(account);
    await storeFiles(account, publicId);
    const host = `${publicId}.projects.localhost:3000`;
    const page = `/${account.username}/projects/orbite`;
    const image = `/assets/projects/${publicId}/image`;
    const requests = () => [
      visit(page),
      visit(image),
      visit('/', host),
      visit('/js/game.js', host),
    ];

    const shown = await Promise.all(requests());
    expect(shown.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(shown[1].headers['cache-control']).toBe('no-cache');
    const { etag } = shown[1].headers;
    await visit(image).set('If-None-Match', etag).expect(304);

    await api('patch', `${PROJECTS}/${publicId}`, account)
      .send({ published: false })
      .expect(200);

    for (const hidden of requests()) {
      await hidden.expect(404);
    }
    await visit(image).set('If-None-Match', etag).expect(404);
  });

  describe('deletion', () => {
    it('removes the row and the files of this project only', async () => {
      const account = await createAccount();
      const [gone, kept] = await addNamed(account, 'gone', 'kept');
      const { folder } = await storeFiles(account, gone.publicId);
      const other = await storeFiles(account, kept.publicId);
      const neighbour = `${folder}-neighbour/file.txt`;
      await storage.upload(neighbour, Buffer.from('x'), 'text/plain');
      const otherFiles = await storage.listKeys(`${other.folder}/`);

      await api('delete', `${PROJECTS}/${gone.publicId}`, account).expect(204);

      expect(await countOf(account)).toBe(1);
      expect(await storage.listKeys(`${folder}/`)).toEqual([]);
      expect(await storage.listKeys(`${other.folder}/`)).toEqual(otherFiles);
      expect(otherFiles).toHaveLength(3);
      expect(await storage.listKeys(neighbour)).toEqual([neighbour]);
    });

    it('succeeds and logs when the storage fails', async () => {
      const account = await createAccount();
      const { publicId } = await add(account);
      await storeFiles(account, publicId);
      vi.spyOn(
        app.get<StorageService>('StorageService'),
        'deleteMany',
      ).mockRejectedValue(new StorageUnavailableException());
      const log = vi.spyOn(Logger.prototype, 'error');

      await api('delete', `${PROJECTS}/${publicId}`, account).expect(204);

      expect(await countOf(account)).toBe(0);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        `The files of the deleted project ${publicId} could not be removed`,
      );
    });
  });

  describe.each(['signature', 'minimal'])(
    'script tags on the %s template',
    (template) => {
      const hostile = (field: string) => `"><script>alert(1)</script>${field}`;
      const escaped = (field: string) =>
        `&#34;&gt;&lt;script&gt;alert(1)&lt;/script&gt;${field}`;

      it('are displayed as text', async () => {
        const account = await createAccount();
        await add(account, {
          slug: 'hostile',
          name: hostile('name'),
          description: { fr: hostile('french'), en: hostile('english') },
          stack: [hostile('stack')],
          contributors: [hostile('person')],
          demoUrl: `https://example.com/${hostile('demo').replace(/ /g, '')}`,
          repoUrl: `https://example.com/${hostile('repo')}`,
          featured: true,
        });
        await publish(account);
        await database.manager.update(Portfolio, account.portfolioId, {
          headline: { fr: 'Bonjour', en: 'Hello' },
        });

        for (const [lang, description] of [
          ['fr', 'french'],
          ['en', 'english'],
        ]) {
          const pages = {
            '': ['name', 'stack'],
            '/projects': ['name', 'stack'],
            '/projects/hostile': [
              'name',
              description,
              'stack',
              'person',
              'demo',
              'repo',
            ],
          };
          for (const [page, fields] of Object.entries(pages)) {
            const url = `/${account.username}${page}`;
            const response = await visit(url).query({ template, lang });
            expect(response.status, url).toBe(200);
            expect(response.headers['content-language'], url).toBe(lang);
            for (const field of fields) {
              expect(response.text, `${url} ${lang}`).toContain(escaped(field));
            }
            expect(response.text.replace(PLATFORM_SCRIPT, '')).not.toContain(
              '<script',
            );
          }
        }
      });
    },
  );
});
