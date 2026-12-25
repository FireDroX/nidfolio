import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { type IncomingMessage, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import { MAX_UPLOAD_MS } from '../src/common/uploads/file-receiver.js';
import { Plan } from '../src/plans/entities/plan.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { ProjectBundleResponseDto } from '../src/projects/dto/project-bundle-response.dto.js';
import { Project } from '../src/projects/entities/project.entity.js';
import type { ProjectRepository } from '../src/projects/persistence/project.repository.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import {
  FakeGithub,
  type FakeRepository,
  profile,
  repository,
} from './support/fake-github.js';
import {
  fileForm,
  MULTIPART_TYPE,
  multipart,
  partHeader,
} from './support/multipart.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';
import { buildZip, zeroBomb } from './support/zip-builder.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const PROJECTS = '/api/portfolio/projects';
const BUNDLE = `${PROJECTS}/bundle`;
const ROUNDS = 5;
const MEGABYTE = 1024 * 1024;
const FREE_BUNDLE_BYTES = 50 * MEGABYTE;
const HEAVY_TIMEOUT = 60_000;
const TOO_LARGE = {
  error: 'The archive is too large',
  field: 'file',
  code: 'archive_too_large',
};
const UNPACKED_TOO_LARGE = {
  error: 'The unpacked files are too large',
  field: 'file',
  code: 'extracted_too_large',
};
const NO_STORAGE = {
  error: 'Storage limit reached',
  code: 'storage_limit_reached',
};
const BUSY = {
  error: 'An upload is already in progress',
  code: 'upload_in_progress',
};
const NOT_FOUND = { error: 'Project not found' };

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

function zip(files: Record<string, string>): Buffer {
  return buildZip(
    Object.entries(files).map(([name, content]) => ({
      name,
      content,
      method: 0,
    })),
  );
}

function page(text: string, bytes = 0): Buffer {
  return zip({ 'index.html': text.padEnd(bytes, ' ') });
}

setFlagsFromString('--expose-gc');
const collectGarbage = runInNewContext('gc') as () => void;

describe('playable project uploads', () => {
  const previousTemporary = process.env.TMPDIR;
  let temporary: string;
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let appStorage: StorageService;
  let plans: Plan[];
  let github: FakeGithub;
  let accounts = 0;
  let visitors = 0;

  function address(): string {
    visitors += 1;
    return `10.2.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'post' | 'put' | 'delete' | 'get',
    path: string,
    account?: Account,
    target = app,
  ): request.Test {
    const test = request(target.getHttpServer())
      [method](path)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', address());
    return account ? test.set('Cookie', account.cookie) : test;
  }

  function create(
    account: Account,
    archive = page('<title>One</title>'),
    project: object = { name: 'Orbite' },
    target = app,
  ): request.Test {
    return api('post', BUNDLE, account, target)
      .field('project', JSON.stringify(project))
      .attach('file', archive, 'game.zip');
  }

  function replace(
    account: Account,
    publicId: string,
    archive = page('<title>Two</title>'),
    target = app,
  ): request.Test {
    return api('put', `${PROJECTS}/${publicId}/bundle`, account, target).attach(
      'file',
      archive,
      'game.zip',
    );
  }

  function remove(account: Account, publicId: string): request.Test {
    return api('delete', `${PROJECTS}/${publicId}/bundle`, account);
  }

  async function add(
    account: Account,
    archive?: Buffer,
    project?: object,
  ): Promise<Project> {
    const response = await create(account, archive, project);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const body = response.body as ProjectBundleResponseDto;
    return read(body.project.publicId);
  }

  async function addLink(account: Account): Promise<Project> {
    const response = await api('post', PROJECTS, account).send({
      source: 'link',
      name: 'Linked',
      demoUrl: 'https://example.com/linked',
    });
    expect(response.status).toBe(201);
    return read((response.body as { publicId: string }).publicId);
  }

  function read(publicId: string): Promise<Project> {
    return database.manager.findOneByOrFail(Project, { publicId });
  }

  async function createAccount(): Promise<Account> {
    accounts += 1;
    const email = `bundles-${accounts}@example.org`;
    const username = `uploader-${accounts}`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, username, email),
      address(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    const account = { id, username, cookie, portfolioId: 0 };
    await api('post', '/api/portfolio', account)
      .send({ username, template: 'minimal' })
      .expect(201);
    const portfolio = await database.manager.findOneByOrFail(Portfolio, {
      userId: id,
    });
    await database.manager.update(Portfolio, portfolio.id, {
      status: 'published',
    });
    return { ...account, portfolioId: portfolio.id };
  }

  function limit(changes: {
    maxBundleBytes?: number;
    maxStorageBytes?: number;
    maxProjects?: number;
  }) {
    const { maxBundleBytes, maxStorageBytes, maxProjects } = changes;
    return database.manager.update(
      Plan,
      { code: 'free' },
      {
        ...(maxBundleBytes && { maxBundleBytes: String(maxBundleBytes) }),
        ...(maxStorageBytes && { maxStorageBytes: String(maxStorageBytes) }),
        ...(maxProjects !== undefined && { maxProjects }),
      },
    );
  }

  async function stored({ portfolioId }: Account): Promise<string[]> {
    return (await storage.listKeys(`portfolios/${portfolioId}/`)).sort();
  }

  function play({ publicId }: Project, url = '/'): request.Test {
    return request(app.getHttpServer())
      .get(url)
      .set('Host', `${publicId}.projects.localhost:3000`);
  }

  async function expectUntouched(
    account: Account,
    project: Project,
    files: string[],
    content = '<title>One</title>',
  ) {
    await expect(read(project.publicId)).resolves.toMatchObject({
      bundleKey: project.bundleKey,
      bundleBytes: project.bundleBytes,
      source: project.source,
    });
    expect(await stored(account)).toEqual(files);
    const served = await play(project);
    expect(served.status).toBe(200);
    expect(served.text).toContain(content);
  }

  function openUpload(
    account: Account,
    path = BUNDLE,
    method = 'POST',
    headers: Record<string, string | number> = {},
  ) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const answer = Promise.withResolvers<{ status: number; body: unknown }>();
    const upload = httpRequest({
      port,
      path,
      method,
      headers: {
        host: APP_HOST,
        origin: APP,
        cookie: account.cookie,
        connection: 'keep-alive',
        'content-type': MULTIPART_TYPE,
        'x-forwarded-for': address(),
        ...headers,
      },
    });
    upload.on('response', (response: IncomingMessage) => {
      let text = '';
      response.on('data', (chunk: Buffer) => (text += chunk.toString()));
      response.on('end', () =>
        answer.resolve({
          status: response.statusCode!,
          body: JSON.parse(text) as unknown,
        }),
      );
    });
    upload.on('error', answer.reject);
    return { upload, answer: answer.promise };
  }

  async function until(condition: () => Promise<boolean>): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if (await condition()) {
        return;
      }
      await setTimeout(25);
    }
    expect.fail('the condition never held');
  }

  beforeAll(async () => {
    temporary = await mkdtemp(join(tmpdir(), 'bundles-e2e-'));
    process.env.TMPDIR = temporary;
    database = await openTestDatabase();
    storage = await openTestStorage();
    plans = await database.manager.find(Plan);
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
    appStorage = app.get<StorageService>('StorageService');
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const { code, ...limits } of plans) {
      await database.manager.update(Plan, { code }, limits);
    }
    expect(await readdir(temporary)).toEqual([]);
  });

  afterAll(async () => {
    await storage.deleteMany(await storage.listKeys('portfolios/'));
    await database.manager.deleteAll(User);
    await app.close();
    await database.destroy();
    if (previousTemporary === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previousTemporary;
    }
    await rm(temporary, { recursive: true, force: true });
  });

  it('creates a project from an archive and plays it', async () => {
    const account = await createAccount();
    const archive = zip({
      'index.html': '<script src="https://cdn.example.com/a.js"></script>',
      'js/game.js': '1;',
    });

    const response = await create(account, archive, {
      name: '  Orbite  ',
      stack: ['TypeScript'],
    });

    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const { project, warnings } = response.body as ProjectBundleResponseDto;
    expect(project).toMatchObject({
      name: 'Orbite',
      slug: 'orbite',
      source: 'static',
      demoUrl: null,
      playable: true,
      stack: ['TypeScript'],
    });
    expect(warnings).toEqual([
      { file: 'index.html', url: 'https://cdn.example.com/a.js' },
    ]);
    expect(response.headers['cache-control']).toBe('no-store');
    const saved = await read(project.publicId);
    expect(saved.bundleBytes).toBe('54');
    expect(await stored(account)).toEqual([
      `${saved.bundleKey}/index.html`,
      `${saved.bundleKey}/js/game.js`,
    ]);
    expect((await play(saved, '/js/game.js')).status).toBe(200);
  });

  it('adds files to a linked project and keeps its source', async () => {
    const account = await createAccount();
    const link = await addLink(account);

    const response = await replace(account, link.publicId);

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.body).toMatchObject({
      project: { source: 'link', playable: true },
      warnings: [],
    });
    expect((await play(link)).text).toContain('<title>Two</title>');
  });

  it('replaces the files under a new key and removes the old ones', async () => {
    const account = await createAccount();
    const before = await add(
      account,
      zip({ 'index.html': '<title>One</title>', 'old.js': '1;' }),
    );

    await replace(
      account,
      before.publicId,
      page('<title>Two</title>', 90),
    ).expect(200);

    const after = await read(before.publicId);
    expect(after.bundleKey).not.toBe(before.bundleKey);
    expect(after.bundleBytes).toBe('90');
    expect(await stored(account)).toEqual([`${after.bundleKey}/index.html`]);
    expect((await play(after)).text).toContain('<title>Two</title>');
    expect((await play(after, '/old.js')).status).toBe(404);
  });

  describe('quotas', () => {
    it('counts the new size in place of the old one', async () => {
      const account = await createAccount();
      await limit({ maxStorageBytes: 1500 });
      const project = await add(account, page('<title>One</title>', 1000));
      await replace(account, project.publicId, page('two', 1500)).expect(200);
      const full = await read(project.publicId);
      const files = await stored(account);
      const refused = await replace(account, full.publicId, page('x', 1501));
      expect(refused.status).toBe(409);
      expect(refused.body).toEqual(NO_STORAGE);
      await expectUntouched(account, full, files, 'two');
    });

    it('counts the other projects, hidden ones included', async () => {
      const account = await createAccount();
      await limit({ maxStorageBytes: 1000 });
      await add(account, page('a', 600), { name: 'a', published: false });
      const refused = await create(account, page('b', 401), { name: 'b' });
      expect(refused.status).toBe(409);
      expect(refused.body).toEqual(NO_STORAGE);
      expect(await stored(account)).toHaveLength(1);
      await add(account, page('b', 400), { name: 'b' });
      const full = await create(account, page('c'), { name: 'c' });
      expect(full.body).toEqual(NO_STORAGE);
    });

    it('tells the space used by the stored files', async () => {
      const account = await createAccount();
      await limit({ maxBundleBytes: 2000, maxStorageBytes: 3000 });
      const project = await add(account, page('a', 600), {
        name: 'a',
        published: false,
      });
      const quota = async () =>
        (await api('get', `${PROJECTS}/quota`, account).expect(200))
          .body as object;
      await expect(quota()).resolves.toMatchObject({
        maxBundleBytes: 2000,
        maxStorageBytes: 3000,
        usedStorageBytes: 600,
      });
      await replace(account, project.publicId, page('a', 700)).expect(200);
      await expect(quota()).resolves.toMatchObject({ usedStorageBytes: 700 });
      await api('delete', `${PROJECTS}/${project.publicId}`, account).expect(
        204,
      );
      await expect(quota()).resolves.toMatchObject({ usedStorageBytes: 0 });
    });

    it('reads the size limits from the plan', async () => {
      const account = await createAccount();
      await limit({ maxBundleBytes: 500 });
      const archive = page('<title>One</title>', 600);
      const refused = await create(account, archive);
      expect(refused.status).toBe(413);
      expect(refused.body).toEqual(TOO_LARGE);
      await limit({ maxBundleBytes: 2000 });
      await add(account, archive);
    });

    it('limits the unpacked size too', async () => {
      const account = await createAccount();
      await limit({ maxBundleBytes: 1000 });
      const bomb = buildZip([
        { name: 'index.html', content: ' '.repeat(5000) },
      ]);
      const refused = await create(account, bomb);
      expect(refused.status).toBe(413);
      expect(refused.body).toEqual(UNPACKED_TOO_LARGE);
      expect(await stored(account)).toEqual([]);
    });

    it('takes an archive of exactly the limit, not one byte more', async () => {
      const account = await createAccount();
      const archive = page('<title>One</title>');
      await limit({ maxBundleBytes: archive.length - 1 });
      const refused = await create(account, archive);
      expect(refused.status).toBe(413);
      expect(refused.body).toEqual(TOO_LARGE);
      await limit({ maxBundleBytes: archive.length });
      await add(account, archive);
    });

    it('refuses a creation past the project limit', async () => {
      const account = await createAccount();
      await limit({ maxProjects: 1 });
      const project = await add(account);
      const files = await stored(account);
      const refused = await create(account, page('b'), { name: 'b' });
      expect(refused.status).toBe(409);
      expect(refused.body).toEqual({ error: 'Project limit reached' });
      expect(await stored(account)).toEqual(files);
      await replace(account, project.publicId).expect(200);
    });

    describe('with the limits of the migrations', () => {
      it(
        'takes a free archive of 50 MiB, not one byte more',
        async () => {
          const account = await createAccount();
          const overhead = page('x').length - 1;
          const exact = page('x', FREE_BUNDLE_BYTES - overhead);
          const over = page('x', FREE_BUNDLE_BYTES - overhead + 1);
          expect(exact).toHaveLength(FREE_BUNDLE_BYTES);
          expect(over).toHaveLength(FREE_BUNDLE_BYTES + 1);

          const refused = await create(account, over);
          expect(refused.status).toBe(413);
          expect(refused.body).toEqual(TOO_LARGE);
          await add(account, exact);
        },
        HEAVY_TIMEOUT,
      );

      it(
        'takes 50 MiB of unpacked free files, not one byte more',
        async () => {
          const account = await createAccount();
          const index = await zeroBomb('index.html', 50);

          const refused = await create(
            account,
            buildZip([index, { name: 'extra.bin', content: 'x' }]),
          );
          expect(refused.status).toBe(413);
          expect(refused.body).toEqual(UNPACKED_TOO_LARGE);
          expect(await stored(account)).toEqual([]);
          await add(account, buildZip([index]));
        },
        HEAVY_TIMEOUT,
      );

      it.each([
        ['free', 100 * MEGABYTE],
        ['pro', 500 * MEGABYTE],
      ] as const)(
        'stops the projects of a %s account at %s bytes',
        async (plan, total) => {
          const account = await createAccount();
          await database.manager.update(User, account.id, { plan });
          const first = await add(account);
          await database.manager.update(Project, first.id, {
            bundleBytes: String(total - 100),
          });

          const refused = await create(account, page('b', 101), { name: 'b' });
          expect(refused.status).toBe(409);
          expect(refused.body).toEqual(NO_STORAGE);
          await add(account, page('b', 100), { name: 'b' });
        },
      );

      it(
        'takes from a pro account a project too large for a free one',
        async () => {
          const account = await createAccount();
          await database.manager.update(User, account.id, { plan: 'pro' });
          await add(account, buildZip([await zeroBomb('index.html', 51)]));
        },
        HEAVY_TIMEOUT,
      );
    });

    it('lets only one of two simultaneous uploads through', async () => {
      const other = await createTestApp({ origins: {}, trustProxyHops: 1 });
      const otherStorage = other.get<StorageService>('StorageService');
      try {
        for (let round = 0; round < ROUNDS; round += 1) {
          const account = await createAccount();
          await limit({ maxStorageBytes: 1000 });
          let waiting = 0;
          const both = Promise.withResolvers<void>();
          for (const target of [appStorage, otherStorage]) {
            const upload = target.uploadFile.bind(target);
            vi.spyOn(target, 'uploadFile').mockImplementation(
              async (...args) => {
                await upload(...args);
                if (++waiting === 2) {
                  both.resolve();
                }
                await both.promise;
              },
            );
          }

          const responses = await Promise.all([
            create(account, page('a', 600), { name: 'a' }),
            create(account, page('b', 600), { name: 'b' }, other),
          ]);

          const statuses = responses.map(({ status }) => status).sort();
          expect(statuses).toEqual([201, 409]);
          expect(responses.find(({ status }) => status === 409)!.body).toEqual(
            NO_STORAGE,
          );
          const projects = await database.manager.findBy(Project, {
            portfolioId: account.portfolioId,
          });
          expect(projects).toMatchObject([{ bundleBytes: '600' }]);
          expect(await stored(account)).toEqual([
            `${projects[0].bundleKey}/index.html`,
          ]);
          vi.restoreAllMocks();
        }
      } finally {
        await other.close();
      }
    });
  });

  describe('one upload at a time', () => {
    it('refuses a second upload of the account, then allows it', async () => {
      const [account, other] = [await createAccount(), await createAccount()];
      const upload = appStorage.uploadFile.bind(appStorage);
      const gate = Promise.withResolvers<void>();
      const reached = Promise.withResolvers<void>();
      vi.spyOn(appStorage, 'uploadFile').mockImplementationOnce(
        async (...args) => {
          reached.resolve();
          await gate.promise;
          await upload(...args);
        },
      );
      const first = create(account).then((response) => response);
      await reached.promise;
      const second = await create(account, page('b'), { name: 'b' });
      expect(second.status).toBe(409);
      expect(second.body).toEqual(BUSY);
      await add(other);
      gate.resolve();
      expect((await first).status).toBe(201);
      await add(account, page('b'), { name: 'b' });
      await create(account, Buffer.from('not a zip'), { name: 'c' }).expect(
        400,
      );
      await add(account, page('c'), { name: 'c' });
    });

    it('gives a slow upload as long as the server accepts one', () => {
      expect(app.getHttpServer().requestTimeout).toBe(MAX_UPLOAD_MS);
    });

    it('frees the place when the client leaves', async () => {
      const account = await createAccount();
      const log = vi.spyOn(Logger.prototype, 'error');
      const { upload, answer } = openUpload(account);
      answer.catch(() => undefined);
      upload.write(partHeader({ name: 'file', filename: 'game.zip' }));
      upload.write(Buffer.alloc(1000));
      await until(async () => (await readdir(temporary)).length === 1);
      expect((await create(account)).body).toEqual(BUSY);

      upload.destroy();

      await until(async () => (await readdir(temporary)).length === 0);
      await add(account);
      expect(log).not.toHaveBeenCalled();
    });

    it.each([0, 1000])(
      'frees the place when the client left with %s bytes sent',
      async (bytes) => {
        const account = await createAccount();
        const repository = app.get<ProjectRepository>('ProjectsRepository');
        const findPlan = repository.findPlan.bind(repository);
        const gate = Promise.withResolvers<void>();
        const reached = Promise.withResolvers<IncomingMessage>();
        app.getHttpServer().once('request', reached.resolve);
        vi.spyOn(repository, 'findPlan').mockImplementationOnce(
          async (userId) => {
            await gate.promise;
            return findPlan(userId);
          },
        );
        const log = vi.spyOn(Logger.prototype, 'error');
        const { upload, answer } = openUpload(account);
        answer.catch(() => undefined);
        upload.flushHeaders();
        upload.write(Buffer.alloc(bytes));
        const incoming = await reached.promise;

        upload.destroy();
        await until(() => Promise.resolve(incoming.socket.destroyed));
        gate.resolve();

        await until(async () => (await create(account)).status === 201);
        expect(await readdir(temporary)).toEqual([]);
        expect(log).not.toHaveBeenCalled();
      },
    );
  });

  describe('a client that leaves while its files are verified', () => {
    async function leaveDuringVerification(
      account: Account,
      path: string,
      method: string,
      body: Buffer,
    ): Promise<void> {
      const upload = appStorage.uploadFile.bind(appStorage);
      const gate = Promise.withResolvers<void>();
      const reached = Promise.withResolvers<void>();
      const incoming = Promise.withResolvers<IncomingMessage>();
      app.getHttpServer().once('request', incoming.resolve);
      vi.spyOn(appStorage, 'uploadFile').mockImplementationOnce(
        async (...args) => {
          reached.resolve();
          await gate.promise;
          await upload(...args);
        },
      );
      const sent = openUpload(account, path, method);
      sent.answer.catch(() => undefined);
      sent.upload.end(body);
      await reached.promise;
      const { socket } = await incoming.promise;

      sent.upload.destroy();
      await until(() => Promise.resolve(socket.destroyed));
      gate.resolve();
    }

    const bundle = fileForm(page('<title>Two</title>'));

    async function placeIsFree(account: Account): Promise<void> {
      await until(
        async () =>
          (await create(account, Buffer.from('x'), { name: 'x' })).status !==
          409,
      );
    }

    it('creates no project and keeps no file', async () => {
      const account = await createAccount();

      await leaveDuringVerification(
        account,
        BUNDLE,
        'POST',
        multipart(
          { name: 'project', content: '{"name":"Orbite"}' },
          {
            name: 'file',
            filename: 'game.zip',
            content: page('<title>One</title>'),
          },
        ),
      );
      await placeIsFree(account);

      expect(
        await database.manager.countBy(Project, {
          portfolioId: account.portfolioId,
        }),
      ).toBe(0);
      expect(await stored(account)).toEqual([]);
    });

    it('keeps the old version', async () => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);

      await leaveDuringVerification(
        account,
        `${PROJECTS}/${project.publicId}/bundle`,
        'PUT',
        bundle,
      );
      await placeIsFree(account);

      await expectUntouched(account, project, files);
    });
  });

  describe('too large', () => {
    it('answers 413 to an announced size before reading it', async () => {
      const account = await createAccount();
      await limit({ maxBundleBytes: 1000 });
      const { upload, answer } = openUpload(account, BUNDLE, 'POST', {
        'content-length': 10 * MEGABYTE,
      });
      upload.flushHeaders();
      await expect(answer).resolves.toEqual({ status: 413, body: TOO_LARGE });
      upload.destroy();
      expect(await stored(account)).toEqual([]);
    });

    it('answers 413 while the client is still sending', async () => {
      const account = await createAccount();
      await limit({ maxBundleBytes: MEGABYTE });
      const { upload, answer } = openUpload(account);
      let answered = false;
      void answer.then(() => (answered = true));
      const block = Buffer.alloc(64 * 1024);
      const send = () => new Promise((resolve) => upload.write(block, resolve));
      const held = () => process.memoryUsage().arrayBuffers;
      const start = held();
      upload.write(partHeader({ name: 'file', filename: 'game.zip' }));

      for (let sent = 0; !answered; sent += block.length) {
        expect(sent).toBeLessThan(64 * MEGABYTE);
        await send();
        await setTimeout(1);
      }
      await expect(answer).resolves.toEqual({ status: 413, body: TOO_LARGE });
      await until(async () => (await readdir(temporary)).length === 0);
      for (let sent = 0; sent < 256 * MEGABYTE; sent += block.length) {
        await send();
      }
      const allowed = start + 32 * MEGABYTE;
      for (let attempt = 0; attempt < 40 && held() > allowed; attempt += 1) {
        collectGarbage();
        await setTimeout(25);
      }

      expect(upload.destroyed).toBe(false);
      expect(held()).toBeLessThan(allowed);
      upload.end();
      expect(await stored(account)).toEqual([]);
    });
  });

  describe('form', () => {
    const file = {
      name: 'file',
      filename: 'game.zip',
      content: page('<title>One</title>'),
    };
    const project = (content: string) => ({ name: 'project', content });

    it.each([
      ['no file', multipart(project('{"name":"a"}')), 'file'],
      ['no project', multipart(file), 'project'],
      ['a project that is not JSON', multipart(project('{'), file), 'project'],
      ['a project that is a list', multipart(project('[]'), file), 'project'],
      ['a project that is null', multipart(project('null'), file), 'project'],
      ['no name', multipart(project('{}'), file), 'name'],
      [
        'a source',
        multipart(project('{"name":"a","source":"link"}'), file),
        'source',
      ],
      [
        'an address that is not https',
        multipart(project('{"name":"a","demoUrl":"http://a.test"}'), file),
        'demoUrl',
      ],
      [
        'a project that is too long',
        multipart(project(`{"name":"${'a'.repeat(70_000)}"}`), file),
        'project',
      ],
      ['two files', multipart(project('{"name":"a"}'), file, file), 'file'],
      [
        'a truncated form',
        multipart(project('{"name":"a"}'), file).subarray(0, -40),
        'file',
      ],
      ['a form that is not one', Buffer.from('nonsense'), 'file'],
    ])('answers 400 to %s', async (_, body, field) => {
      const account = await createAccount();
      const response = await api('post', BUNDLE, account)
        .set('Content-Type', MULTIPART_TYPE)
        .send(body);
      expect(response.status, JSON.stringify(response.body)).toBe(400);
      expect(response.body).toMatchObject({ field });
      expect(await stored(account)).toEqual([]);
      expect(
        await database.manager.countBy(Project, {
          portfolioId: account.portfolioId,
        }),
      ).toBe(0);
    });

    it('answers 400 to a body that is not a form', async () => {
      const account = await createAccount();
      const response = await api('post', BUNDLE, account).send({ name: 'a' });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'Expected a multipart form',
        field: 'file',
      });
    });
  });

  describe('failure', () => {
    it.each([
      [
        'a damaged archive',
        Buffer.from('not a zip'),
        {
          error: 'The file is not a readable ZIP archive, or it is damaged',
          code: 'invalid_archive',
        },
      ],
      [
        'a forbidden file',
        zip({ 'index.html': 'x', 'run.exe': 'x' }),
        {
          error: 'This type of file is not allowed: run.exe',
          code: 'forbidden_file_type',
          file: 'run.exe',
        },
      ],
      [
        'no index',
        zip({ 'page.html': 'x' }),
        {
          error: 'index.html is missing at the root of the archive',
          code: 'missing_index',
        },
      ],
    ])('keeps the old version after %s', async (_, archive, refusal) => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);
      const response = await replace(account, project.publicId, archive);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ ...refusal, field: 'file' });
      await expectUntouched(account, project, files);
    });

    it('keeps the old version when the storage fails midway', async () => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);
      const upload = appStorage.uploadFile.bind(appStorage);
      vi.spyOn(appStorage, 'uploadFile')
        .mockImplementationOnce(upload)
        .mockRejectedValueOnce(new StorageUnavailableException());
      const response = await replace(
        account,
        project.publicId,
        zip({ 'index.html': 'x', 'a.js': 'x' }),
      );
      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Internal server error' });
      await expectUntouched(account, project, files);
    });

    it('keeps the old version when the quota is refused late', async () => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);
      const upload = appStorage.uploadFile.bind(appStorage);
      vi.spyOn(appStorage, 'uploadFile').mockImplementationOnce(
        async (...args) => {
          await upload(...args);
          await limit({ maxStorageBytes: 1 });
        },
      );
      const response = await replace(account, project.publicId);
      expect(response.body).toEqual(NO_STORAGE);
      await expectUntouched(account, project, files);
    });

    it('removes the new files when the slug is taken', async () => {
      const account = await createAccount();
      await add(account);
      const files = await stored(account);
      const response = await create(account);
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: 'Slug already used',
        field: 'slug',
      });
      expect(await stored(account)).toEqual(files);
    });

    it.each(['before', 'after'])(
      'keeps the new files when the database fails %s the commit',
      async (moment) => {
        const account = await createAccount();
        const project = await add(account);
        const repository = app.get<ProjectRepository>('ProjectsRepository');
        const save = repository.replaceBundle.bind(repository);
        vi.spyOn(repository, 'replaceBundle').mockImplementationOnce(
          async (...args) => {
            if (moment === 'after') {
              await save(...args);
            }
            throw new Error('connection lost');
          },
        );
        const log = vi.spyOn(Logger.prototype, 'error');

        const response = await replace(account, project.publicId);

        expect(response.status).toBe(500);
        expect(response.body).toEqual({ error: 'Internal server error' });
        expect(await stored(account)).toHaveLength(2);
        const served = await play(project);
        expect(served.status).toBe(200);
        expect(served.text).toContain(moment === 'after' ? 'Two' : 'One');
        expect(log).toHaveBeenCalledWith(
          'An upload could not be confirmed, its files are left to the cleanup: Error',
        );
      },
    );
  });

  describe('removal of the files', () => {
    it('is refused when the project has nothing else to show', async () => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);
      const response = await remove(account, project.publicId);
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error:
          'These files are all this project has to show. Add a demo link or delete the project.',
      });
      await expectUntouched(account, project, files);
    });

    it('turns a project with a demo link into a linked one', async () => {
      const account = await createAccount();
      const project = await add(account, undefined, {
        name: 'Orbite',
        demoUrl: 'https://example.com/orbite',
      });
      await remove(account, project.publicId).expect(204);
      await expect(read(project.publicId)).resolves.toMatchObject({
        source: 'link',
        bundleKey: null,
        bundleBytes: '0',
      });
      expect(await stored(account)).toEqual([]);
      expect((await play(project)).status).toBe(404);
      await remove(account, project.publicId).expect(204);
    });

    it('is allowed on a linked project', async () => {
      const account = await createAccount();
      const link = await addLink(account);
      await remove(account, link.publicId).expect(204);
      await replace(account, link.publicId).expect(200);
      await remove(account, link.publicId).expect(204);
      await expect(read(link.publicId)).resolves.toMatchObject({
        source: 'link',
        bundleKey: null,
      });
      expect(await stored(account)).toEqual([]);
    });
  });

  describe('protection', () => {
    it("answers 404 about another account's project", async () => {
      const [owner, intruder] = [await createAccount(), await createAccount()];
      const project = await add(owner);
      const files = await stored(owner);
      const uploads = vi.spyOn(appStorage, 'uploadFile');
      for (const publicId of [project.publicId, 'aaaaaaaaaaaaaaaa', 'order']) {
        for (const response of [
          await replace(intruder, publicId),
          await remove(intruder, publicId),
        ]) {
          expect(response.status, publicId).toBe(404);
          expect(response.body).toEqual(NOT_FOUND);
        }
      }
      expect(uploads).not.toHaveBeenCalled();
      expect(await stored(intruder)).toEqual([]);
      await expectUntouched(owner, project, files);
    });

    it('requires a session and the application origin', async () => {
      const account = await createAccount();
      const project = await add(account);
      const path = `${PROJECTS}/${project.publicId}/bundle`;
      for (const [method, url] of [
        ['post', BUNDLE],
        ['put', path],
        ['delete', path],
      ] as const) {
        await api(method, url).expect(401);
        await api(method, url, account)
          .set('Origin', 'https://evil.example')
          .expect(403);
      }
    });

    it('limits the uploads of an address', async () => {
      const account = await createAccount();
      const path = `${PROJECTS}/aaaaaaaaaaaaaaaa/bundle`;
      const send = (method: 'post' | 'put') =>
        api(method, method === 'post' ? BUNDLE : path, account).set(
          'X-Forwarded-For',
          '10.9.9.9',
        );
      for (let attempt = 0; attempt < 5; attempt += 1) {
        for (const method of ['post', 'put'] as const) {
          expect((await send(method)).status).not.toBe(429);
        }
      }
      await send('post').expect(429);
      await send('put').expect(429);
    });
  });

  describe('from a GitHub repository', () => {
    function own(account: Account, changes: Partial<FakeRepository> = {}) {
      const id = account.id * 100;
      github.addRepositories(
        repository(id, accounts, {
          tree: ['docs/index.html'],
          archive: zip({
            'repo-1a2b/README.md': 'read me',
            'repo-1a2b/docs/index.html': '<title>Docs</title>',
            'repo-1a2b/docs/CNAME': 'example.org',
          }),
          ...changes,
        }),
      );
      return id;
    }

    const folders = (account: Account, id: number | string) =>
      api('get', `${PROJECTS}/github/${id}/folders`, account);

    const createFrom = (account: Account, repositoryId: number) =>
      api('post', `${BUNDLE}/github`, account).send({
        project: { name: 'Orbite' },
        repositoryId,
        folder: 'docs',
      });

    const replaceFrom = (
      account: Account,
      publicId: string,
      repositoryId: number,
      folder = 'docs',
    ) =>
      api('put', `${PROJECTS}/${publicId}/bundle/github`, account).send({
        repositoryId,
        folder,
      });

    it('lists the folders, then creates and plays the project', async () => {
      const account = await createAccount();
      const id = own(account);
      const listed = await folders(account, id).expect(200);
      expect(listed.body).toEqual({ folders: ['docs'], truncated: false });

      const response = await createFrom(account, id).expect(201);
      const body = response.body as ProjectBundleResponseDto;
      expect(body.ignored).toEqual(['CNAME']);
      const project = await read(body.project.publicId);
      expect(project.source).toBe('static');
      expect(project.repoUrl).toMatch(`/repository-${id}`);
      expect((await play(project)).text).toContain('<title>Docs</title>');
      expect(github.downloads.map(({ url }) => url)).toEqual([
        expect.stringMatching(
          /^https:\/\/codeload\.github\.com\/.+\/zip\/HEAD$/,
        ),
      ]);
    });

    it('replaces the files and keeps the source', async () => {
      const account = await createAccount();
      const linked = await addLink(account);
      await replaceFrom(account, linked.publicId, own(account)).expect(200);
      await expect(read(linked.publicId)).resolves.toMatchObject({
        source: 'link',
        repoUrl: null,
      });
    });

    it('keeps the current version after a failure', async () => {
      const account = await createAccount();
      const project = await add(account);
      const files = await stored(account);
      const id = own(account);
      const missing = await replaceFrom(account, project.publicId, id, 'src');
      expect(missing.status).toBe(400);
      expect(missing.body).toMatchObject({ code: 'missing_index' });
      github.addRepositories(repository(id, accounts, { archive: null }));
      await replaceFrom(account, project.publicId, id).expect(404);
      await expectUntouched(account, project, files);
    });

    it('refuses what is not a public repository of the account', async () => {
      const account = await createAccount();
      const id = own(account, { private: true });
      await folders(account, id).expect(404);
      await createFrom(account, id).expect(404);
      await folders(account, 'abc').expect(404);
      await api('get', `${PROJECTS}/github/${id}/folders`).expect(401);
      expect(github.downloads).toEqual([]);
    });

    it('refuses an unknown field', async () => {
      const account = await createAccount();
      const response = await api('post', `${BUNDLE}/github`, account).send({
        project: { name: 'Orbite' },
        repositoryId: 1,
        folder: '',
        url: 'https://example.org',
      });
      expect(response.body).toMatchObject({ field: 'url' });
    });
  });
});
