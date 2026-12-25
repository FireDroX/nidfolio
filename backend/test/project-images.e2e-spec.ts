import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { type IncomingMessage, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import sharp from 'sharp';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { StorageUnavailableException } from '../src/common/exceptions/storage/storage-unavailable.exception.js';
import { MAX_IMAGE_BYTES } from '../src/images/images.constants.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { ProjectResponseDto } from '../src/projects/dto/project-response.dto.js';
import { Project } from '../src/projects/entities/project.entity.js';
import type { ProjectRepository } from '../src/projects/persistence/project.repository.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { canvas, declaredPng, picture } from './support/images.js';
import { MULTIPART_TYPE, partHeader } from './support/multipart.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE_HOST = 'localhost:3000';
const PROJECTS = '/api/portfolio/projects';
const ROUTES = ['get', 'put', 'delete'] as const;
const UNREADABLE = {
  error: 'The file is not a readable JPEG, PNG, WebP or GIF image',
  field: 'file',
};
const TOO_LARGE = { error: 'The image is too large', field: 'file' };
const BUSY = {
  error: 'An upload is already in progress',
  code: 'upload_in_progress',
};
const NO_PROJECT = { error: 'Project not found' };
const FILE_PART = { name: 'file', filename: 'shot.png' };

type Method = (typeof ROUTES)[number];

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

interface Added {
  publicId: string;
  slug: string;
}

const imageOf = ({ publicId }: Pick<Added, 'publicId'>) =>
  `${PROJECTS}/${publicId}/image`;
const publicImageOf = ({ publicId }: Added) =>
  `/assets/projects/${publicId}/image`;

describe('project images', () => {
  const previousTemporary = process.env.TMPDIR;
  let temporary: string;
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let appStorage: StorageService;
  let github: FakeGithub;
  let image: Buffer;
  let accounts = 0;
  let projects = 0;
  let visitors = 0;

  function address(): string {
    visitors += 1;
    return `10.4.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: Method | 'post' | 'patch',
    path: string,
    account?: Account,
    from = address(),
  ): request.Test {
    const test = request(app.getHttpServer())
      [method](path)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', from);
    return account ? test.set('Cookie', account.cookie) : test;
  }

  function put(
    account: Account,
    project: Added,
    content = image,
    from = address(),
  ): request.Test {
    return api('put', imageOf(project), account, from).attach('file', content, {
      filename: 'shot.png',
      contentType: 'image/png',
    });
  }

  function read(account: Account, project: Added): request.Test {
    return api('get', imageOf(project), account).buffer(true).parse(asBuffer);
  }

  function asBuffer(
    response: request.Response,
    done: (error: Error | null, body: Buffer) => void,
  ) {
    const chunks: Buffer[] = [];
    response.on('data', (chunk: Buffer) => chunks.push(chunk));
    response.on('end', () => done(null, Buffer.concat(chunks)));
  }

  function visit(url: string): request.Test {
    return request(app.getHttpServer()).get(url).set('Host', SITE_HOST);
  }

  async function createAccount(withPortfolio = true): Promise<Account> {
    accounts += 1;
    const email = `thumbnail-${accounts}@example.org`;
    const username = `thumbnail-${accounts}`;
    const cookie = await signIn(
      app,
      github,
      profile(3000 + accounts, username, email),
      address(),
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    const account = { id, username, cookie, portfolioId: 0 };
    if (!withPortfolio) {
      return account;
    }
    await api('post', '/api/portfolio', account)
      .send({ username, template: 'minimal' })
      .expect(201);
    const portfolio = await database.manager.findOneByOrFail(Portfolio, {
      userId: id,
    });
    return { ...account, portfolioId: portfolio.id };
  }

  async function addProject(account: Account): Promise<Added> {
    projects += 1;
    const response = await api('post', PROJECTS, account)
      .send({
        source: 'link',
        name: `Shot ${projects}`,
        demoUrl: 'https://example.com/demo',
      })
      .expect(201);
    return response.body as ProjectResponseDto;
  }

  async function imageKey({ publicId }: Added): Promise<string | null> {
    const project = await database.manager.findOneByOrFail(Project, {
      publicId,
    });
    return project.imageKey;
  }

  async function stored({ portfolioId }: Account): Promise<string[]> {
    return (await storage.listKeys(`portfolios/${portfolioId}/`)).sort();
  }

  async function add(account: Account, project: Added): Promise<string> {
    const response = await put(account, project);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return (await imageKey(project))!;
  }

  async function expectUntouched(
    account: Account,
    project: Added,
    key: string,
  ) {
    await expect(imageKey(project)).resolves.toBe(key);
    expect(await stored(account)).toEqual([key]);
    await read(account, project).expect(200);
  }

  async function sizeOf(account: Account, project: Added) {
    const served = await read(account, project).expect(200);
    const { width, height } = await sharp(served.body as Buffer).metadata();
    return [width, height];
  }

  function openUpload(
    account: Account,
    project: Added,
    headers: Record<string, string | number> = {},
  ) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const answer = Promise.withResolvers<{ status: number; body: unknown }>();
    const upload = httpRequest({
      port,
      path: imageOf(project),
      method: 'PUT',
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
    temporary = await mkdtemp(join(tmpdir(), 'thumbnail-e2e-'));
    process.env.TMPDIR = temporary;
    database = await openTestDatabase();
    storage = await openTestStorage();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
    appStorage = app.get<StorageService>('StorageService');
    image = await picture('png');
  });

  beforeEach(async () => {
    github = new FakeGithub();
    vi.stubGlobal('fetch', github.fetch);
    await database.manager.deleteAll(User);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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

  it.each(ROUTES)('answers 401 to %s without a session', async (method) => {
    await api(method, imageOf({ publicId: 'a'.repeat(16) })).expect(401);
  });

  it.each(['put', 'delete'] as const)(
    'answers 403 to %s from another origin',
    async (method) => {
      const account = await createAccount();
      const project = await addProject(account);
      for (const origin of ['', 'http://evil.example']) {
        await api(method, imageOf(project), account)
          .set('Origin', origin)
          .expect(403);
      }
    },
  );

  it('answers the same 404 for a project the account does not have', async () => {
    const owner = await createAccount();
    const project = await addProject(owner);
    const key = await add(owner, project);
    const other = await createAccount();
    const without = await createAccount(false);

    for (const [account, target, body] of [
      [other, project, NO_PROJECT],
      [owner, { ...project, publicId: 'nope' }, NO_PROJECT],
      [owner, { ...project, publicId: 'a'.repeat(16) }, NO_PROJECT],
      [without, project, { error: 'Portfolio not found' }],
    ] as const) {
      for (const test of [
        api('get', imageOf(target), account),
        put(account, target),
        api('delete', imageOf(target), account),
      ]) {
        const response = await test;
        expect(response.status).toBe(404);
        expect(response.body).toEqual(body);
      }
    }
    await expectUntouched(owner, project, key);
  });

  it('saves, serves, replaces and removes the image', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const path = `${PROJECTS}/${project.publicId}`;
    const missing = await api('get', imageOf(project), account);
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'Project image not found' });
    await api('delete', imageOf(project), account).expect(204);

    const saved = await put(account, project).expect(200);
    const first = (await imageKey(project))!;
    expect(first).toMatch(
      new RegExp(
        `^portfolios/${account.portfolioId}/projects/${project.publicId}/image-[0-9a-f]{32}\\.webp$`,
      ),
    );
    const imageVersion = first.slice(first.lastIndexOf('/') + 1, -5);
    expect(saved.body).toEqual({ imageVersion });
    expect(await stored(account)).toEqual([first]);
    const served = await read(account, project);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(served.headers['cache-control']).toBe('no-store');
    expect(served.headers['x-content-type-options']).toBe('nosniff');
    const listed = await api('get', path, account);
    expect(listed.body).toMatchObject({ imageVersion });
    expect(JSON.stringify(listed.body)).not.toContain('portfolios/');

    const second = await add(account, project);
    expect(second).not.toBe(first);
    expect(await stored(account)).toEqual([second]);

    await api('delete', imageOf(project), account).expect(204);
    await expect(imageKey(project)).resolves.toBeNull();
    expect(await stored(account)).toEqual([]);
    await read(account, project).expect(404);
    const removed = await api('get', path, account);
    expect(removed.body).toMatchObject({ imageVersion: null });
  });

  it.each([
    ['a wide image', 3200, 1000, 1600, 500],
    ['a tall image', 1000, 4000, 400, 1600],
    ['a small image', 300, 200, 300, 200],
  ])(
    'keeps the ratio of %s, 1600 pixels at most',
    async (_, width, height, savedWidth, savedHeight) => {
      const account = await createAccount();
      const project = await addProject(account);

      await put(account, project, await picture('png', width, height)).expect(
        200,
      );

      expect(await sizeOf(account, project)).toEqual([savedWidth, savedHeight]);
    },
  );

  it('keeps no metadata, position included', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const photo = await canvas()
      .jpeg()
      .withExif({
        IFD0: { Copyright: 'Ada' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 0/1' },
      })
      .toBuffer();

    await put(account, project, photo).expect(200);

    const served = await read(account, project);
    const content = served.body as Buffer;
    expect((await sharp(content).metadata()).exif).toBeUndefined();
    expect(content.includes('Ada')).toBe(false);
  });

  it('judges the content and refuses what is not a readable image', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const key = await add(account, project);

    for (const content of [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      Buffer.from('<!doctype html><script>alert(1)</script>'),
      image.subarray(0, image.length >> 1),
      Buffer.alloc(0),
    ]) {
      const refused = await put(account, project, content);
      expect(refused.status).toBe(400);
      expect(refused.body).toEqual(UNREADABLE);
    }
    await expectUntouched(account, project, key);
  });

  it('refuses a file too heavy or of too many pixels', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const key = await add(account, project);

    const announced = openUpload(account, project, {
      'content-length': 2 * MAX_IMAGE_BYTES,
    });
    announced.upload.write(partHeader(FILE_PART));
    await expect(announced.answer).resolves.toEqual({
      status: 413,
      body: TOO_LARGE,
    });
    announced.upload.destroy();

    const streamed = openUpload(account, project);
    streamed.upload.write(partHeader(FILE_PART));
    streamed.upload.write(Buffer.alloc(MAX_IMAGE_BYTES + 1));
    await expect(streamed.answer).resolves.toEqual({
      status: 413,
      body: TOO_LARGE,
    });
    streamed.upload.destroy();

    const bomb = await put(account, project, declaredPng(60_000, 60_000));
    expect(bomb.status).toBe(413);
    expect(bomb.body).toEqual(TOO_LARGE);

    await until(async () => (await readdir(temporary)).length === 0);
    await expectUntouched(account, project, key);
  });

  it('works on one image at a time per account', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const second = await addProject(account);
    const other = await createAccount();
    const theirs = await addProject(other);
    const held = openUpload(account, project);
    held.answer.catch(() => undefined);
    held.upload.write(partHeader(FILE_PART));
    await until(async () => (await readdir(temporary)).length > 0);

    const refused = await put(account, second);
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual(BUSY);
    await api('delete', imageOf(second), account).expect(409);
    await put(other, theirs).expect(200);

    held.upload.destroy();
    await until(async () => (await readdir(temporary)).length === 0);
    await until(async () => (await put(account, project)).status === 200);
  });

  it('limits an address to 10 uploads a minute', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    const from = address();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await put(account, project, image, from).expect(200);
    }

    const refused = await put(account, project, image, from);

    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after-projectimageupload']).toBeDefined();
    await api('get', imageOf(project), account, from).expect(200);
  });

  it.each(['storage', 'database'] as const)(
    'keeps the old image when the %s fails',
    async (failing) => {
      const account = await createAccount();
      const project = await addProject(account);
      const key = await add(account, project);
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      if (failing === 'storage') {
        vi.spyOn(appStorage, 'upload').mockRejectedValueOnce(
          new StorageUnavailableException(),
        );
      } else {
        vi.spyOn(
          app.get<ProjectRepository>('ProjectsRepository'),
          'updateImage',
        ).mockRejectedValueOnce(new Error('database down'));
      }

      const failed = await put(account, project);

      expect(failed.status).toBe(500);
      expect(failed.body).toEqual({ error: 'Internal server error' });
      await expectUntouched(account, project, key);
    },
  );

  it('keeps the image of a draft or hidden project for its owner', async () => {
    const account = await createAccount();
    const shown = await addProject(account);
    const hidden = await addProject(account);
    await add(account, shown);
    await add(account, hidden);
    await api('patch', `${PROJECTS}/${hidden.publicId}`, account)
      .send({ published: false })
      .expect(200);

    await visit(publicImageOf(shown)).expect(404);
    const preview = await api('post', '/api/portfolio/preview', account)
      .send({})
      .expect(201);
    const base = new URL((preview.body as { url: string }).url).pathname;
    await visit(`${base}${publicImageOf(shown)}`).expect(200);
    await visit(`${base}${publicImageOf(hidden)}`).expect(404);

    await api('put', '/api/portfolio/publication', account).expect(200);
    await visit(publicImageOf(shown)).expect(200);
    await visit(publicImageOf(hidden)).expect(404);
    await read(account, hidden).expect(200);
  });

  it('shows a new image at once, on the page and the share image', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    await api('put', '/api/portfolio/publication', account).expect(200);
    const addresses = async () => {
      const { text } = await visit(
        `/${account.username}/projects/${project.slug}`,
      ).expect(200);
      return [
        new RegExp(`${publicImageOf(project)}\\?v=[\\w-]+`).exec(text)?.[0],
        /property="og:image" content="([^"]+)"/.exec(text)![1],
      ];
    };

    await add(account, project);
    const [image, shared] = await addresses();
    await add(account, project);
    const [nextImage, nextShared] = await addresses();

    expect([image, nextImage]).toEqual([
      expect.any(String),
      expect.any(String),
    ]);
    expect(nextImage).not.toBe(image);
    expect(nextShared).not.toBe(shared);
  });

  it.each(['minimal', 'signature'])(
    'shows the pages of the %s template with and without an image',
    async (template) => {
      const account = await createAccount();
      const project = await addProject(account);
      await api('patch', '/api/portfolio/appearance', account)
        .send({ template })
        .expect(200);
      await api('put', '/api/portfolio/publication', account).expect(200);
      const pages = [
        `/${account.username}/projects`,
        `/${account.username}/projects/${project.slug}`,
      ];

      for (const page of pages) {
        const { text } = await visit(page).expect(200);
        expect(text).toContain(`/assets/templates/${template}/style.css`);
        expect(text).not.toContain(publicImageOf(project));
        expect(text).not.toMatch(/<img[^>]*src=""/);
      }

      await add(account, project);

      for (const page of pages) {
        const { text } = await visit(page).expect(200);
        expect(text).toMatch(
          new RegExp(`<img[^>]*src="${publicImageOf(project)}\\?v=`),
        );
      }
    },
  );

  it('removes the image with its project', async () => {
    const account = await createAccount();
    const project = await addProject(account);
    await add(account, project);

    await api('delete', `${PROJECTS}/${project.publicId}`, account).expect(204);

    expect(await stored(account)).toEqual([]);
  });
});
