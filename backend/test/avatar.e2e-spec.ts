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
import { ImageEncoderService } from '../src/images/services/image-encoder.service.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import type { PortfolioRepository } from '../src/portfolios/persistence/portfolio.repository.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { declaredPng, picture } from './support/images.js';
import { MULTIPART_TYPE, partHeader } from './support/multipart.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE_HOST = 'localhost:3000';
const AVATAR = '/api/portfolio/avatar';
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
const NO_AVATAR = { error: 'Avatar not found' };
const FILE_PART = { name: 'file', filename: 'me.png' };

type Method = (typeof ROUTES)[number];

interface Account {
  id: number;
  username: string;
  portfolioId: number;
  cookie: string;
}

describe('avatar', () => {
  const previousTemporary = process.env.TMPDIR;
  let temporary: string;
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let appStorage: StorageService;
  let github: FakeGithub;
  let image: Buffer;
  let accounts = 0;
  let visitors = 0;

  function address(): string {
    visitors += 1;
    return `10.3.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: Method | 'post',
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
    content = image,
    filename = 'me.png',
    contentType = 'image/png',
    from = address(),
  ): request.Test {
    return api('put', AVATAR, account, from).attach('file', content, {
      filename,
      contentType,
    });
  }

  function read(account: Account): request.Test {
    return api('get', AVATAR, account).buffer(true).parse(asBuffer);
  }

  function asBuffer(
    response: request.Response,
    done: (error: Error | null, body: Buffer) => void,
  ) {
    const chunks: Buffer[] = [];
    response.on('data', (chunk: Buffer) => chunks.push(chunk));
    response.on('end', () => done(null, Buffer.concat(chunks)));
  }

  function visit(username: string): request.Test {
    return request(app.getHttpServer())
      .get(`/assets/portfolios/${username}/avatar`)
      .set('Host', SITE_HOST);
  }

  async function createAccount(withPortfolio = true): Promise<Account> {
    accounts += 1;
    const email = `avatar-${accounts}@example.org`;
    const username = `portrait-${accounts}`;
    const cookie = await signIn(
      app,
      github,
      profile(accounts, username, email),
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

  async function avatarKey({ portfolioId }: Account): Promise<string | null> {
    const portfolio = await database.manager.findOneByOrFail(Portfolio, {
      id: portfolioId,
    });
    return portfolio.avatarKey;
  }

  async function stored({ portfolioId }: Account): Promise<string[]> {
    return (await storage.listKeys(`portfolios/${portfolioId}/`)).sort();
  }

  async function expectUntouched(account: Account, key: string) {
    await expect(avatarKey(account)).resolves.toBe(key);
    expect(await stored(account)).toEqual([key]);
    await read(account).expect(200);
  }

  async function add(account: Account): Promise<string> {
    const response = await put(account);
    expect(response.status, JSON.stringify(response.body)).toBe(204);
    return (await avatarKey(account))!;
  }

  function openUpload(
    account: Account,
    headers: Record<string, string | number> = {},
  ) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const answer = Promise.withResolvers<{ status: number; body: unknown }>();
    const upload = httpRequest({
      port,
      path: AVATAR,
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
    temporary = await mkdtemp(join(tmpdir(), 'avatar-e2e-'));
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
    await api(method, AVATAR).expect(401);
  });

  it.each(['put', 'delete'] as const)(
    'answers 403 to %s from another origin',
    async (method) => {
      const account = await createAccount();
      for (const origin of ['', 'http://evil.example']) {
        await api(method, AVATAR, account).set('Origin', origin).expect(403);
      }
    },
  );

  it('answers 404 without a portfolio', async () => {
    const account = await createAccount(false);
    for (const test of [
      api('get', AVATAR, account),
      put(account),
      api('delete', AVATAR, account),
    ]) {
      const response = await test;
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Portfolio not found' });
    }
  });

  it('saves, serves, replaces and removes the avatar', async () => {
    const account = await createAccount();
    const missing = await api('get', AVATAR, account);
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual(NO_AVATAR);
    await api('delete', AVATAR, account).expect(204);

    const first = await add(account);
    expect(first).toMatch(
      new RegExp(
        `^portfolios/${account.portfolioId}/avatar-[0-9a-f]{32}\\.webp$`,
      ),
    );
    expect(await stored(account)).toEqual([first]);
    const served = await read(account);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(served.headers['cache-control']).toBe('no-store');
    await expect(
      sharp(served.body as Buffer).metadata(),
    ).resolves.toMatchObject({ format: 'webp', width: 512, height: 512 });
    const saved = await api('get', '/api/portfolio/profile', account);
    expect(saved.body).toMatchObject({ hasAvatar: true });
    expect(JSON.stringify(saved.body)).not.toContain('avatar-');

    const second = await add(account);
    expect(second).not.toBe(first);
    expect(await stored(account)).toEqual([second]);

    await api('delete', AVATAR, account).expect(204);
    await expect(avatarKey(account)).resolves.toBeNull();
    expect(await stored(account)).toEqual([]);
    await read(account).expect(404);
    const removed = await api('get', '/api/portfolio/profile', account);
    expect(removed.body).toMatchObject({ hasAvatar: false });
  });

  it('judges the content, not the name or the announced type', async () => {
    const account = await createAccount();
    await put(account, image, 'page.html', 'text/html').expect(204);
    const key = (await avatarKey(account))!;

    for (const content of [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      Buffer.from('<!doctype html><script>alert(1)</script>'),
      image.subarray(0, image.length >> 1),
      Buffer.alloc(0),
    ]) {
      const refused = await put(account, content);
      expect(refused.status).toBe(400);
      expect(refused.body).toEqual(UNREADABLE);
    }
    await expectUntouched(account, key);
  });

  it('refuses a form that is not one file', async () => {
    const account = await createAccount();
    const attempts = [
      api('put', AVATAR, account).send({ file: 'x' }),
      api('put', AVATAR, account).attach('other', image, 'me.png'),
      api('put', AVATAR, account).field('name', 'Ada'),
      put(account).attach('file', image, 'again.png'),
    ];
    for (const attempt of attempts) {
      const refused = await attempt;
      expect(refused.status).toBe(400);
    }
    expect(await stored(account)).toEqual([]);
  });

  it('refuses a file too heavy, announced or while receiving it', async () => {
    const account = await createAccount();
    const key = await add(account);

    const announced = openUpload(account, {
      'content-length': 2 * MAX_IMAGE_BYTES,
    });
    announced.upload.write(partHeader(FILE_PART));
    await expect(announced.answer).resolves.toEqual({
      status: 413,
      body: TOO_LARGE,
    });
    announced.upload.destroy();

    const streamed = openUpload(account);
    streamed.upload.write(partHeader(FILE_PART));
    streamed.upload.write(Buffer.alloc(MAX_IMAGE_BYTES + 1));
    await expect(streamed.answer).resolves.toEqual({
      status: 413,
      body: TOO_LARGE,
    });
    streamed.upload.destroy();

    await until(async () => (await readdir(temporary)).length === 0);
    await expectUntouched(account, key);
  });

  it('refuses too many pixels, however small the file', async () => {
    const account = await createAccount();
    const refused = await put(account, declaredPng(60_000, 60_000));
    expect(refused.status).toBe(413);
    expect(refused.body).toEqual(TOO_LARGE);
    expect(await stored(account)).toEqual([]);
  });

  it('keeps answering while it processes a giant image', async () => {
    const account = await createAccount();
    const giant = await picture('gif', 5000, 5000);
    const encoder = app.get(ImageEncoderService);
    const encode = encoder.encode.bind(encoder);
    const started = Promise.withResolvers<void>();
    let finished = false;
    vi.spyOn(encoder, 'encode').mockImplementation(async (path, size) => {
      started.resolve();
      const result = await encode(path, size);
      finished = true;
      return result;
    });

    const saving = put(account, giant).then((response) => response);
    await started.promise;
    await api('get', '/api/health').expect(200);

    expect(finished).toBe(false);
    expect((await saving).status).toBe(204);
  });

  it('works on one upload at a time and lets go of a client that leaves', async () => {
    const account = await createAccount();
    const other = await createAccount();
    const held = openUpload(account);
    held.answer.catch(() => undefined);
    held.upload.write(partHeader(FILE_PART));
    await until(async () => (await readdir(temporary)).length > 0);

    const second = await put(account);
    expect(second.status).toBe(409);
    expect(second.body).toEqual(BUSY);
    await api('delete', AVATAR, account).expect(409);
    await put(other).expect(204);

    held.upload.destroy();
    await until(async () => (await readdir(temporary)).length === 0);
    await until(async () => (await put(account)).status === 204);
    expect(await stored(account)).toHaveLength(1);
  });

  it('limits an address to 10 uploads a minute', async () => {
    const account = await createAccount();
    const from = address();
    const upload = () => put(account, image, 'me.png', 'image/png', from);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await upload().expect(204);
    }
    const refused = await upload();
    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after-avatarupload']).toBeDefined();
    await api('get', AVATAR, account, from).expect(200);
  });

  it('keeps the old avatar when the storage fails', async () => {
    const account = await createAccount();
    const key = await add(account);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(appStorage, 'upload').mockRejectedValueOnce(
      new StorageUnavailableException(),
    );

    const failed = await put(account);

    expect(failed.status).toBe(500);
    expect(failed.body).toEqual({ error: 'Internal server error' });
    await expectUntouched(account, key);
  });

  it('keeps the old avatar when the database fails', async () => {
    const account = await createAccount();
    const key = await add(account);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(
      app.get<PortfolioRepository>('PortfoliosRepository'),
      'updateByUserId',
    ).mockRejectedValueOnce(new Error('database down'));

    const failed = await put(account);

    expect(failed.status).toBe(500);
    expect(failed.body).toEqual({ error: 'Internal server error' });
    await expectUntouched(account, key);
  });

  it('shows the avatar of a draft to its owner only', async () => {
    const account = await createAccount();
    const other = await createAccount();
    await add(account);

    await read(account).expect(200);
    const theirs = await api('get', AVATAR, other);
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual(NO_AVATAR);
    await visit(account.username).expect(404);

    await api('put', '/api/portfolio/publication', account).expect(200);
    const served = await visit(account.username);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');

    await api('delete', '/api/portfolio/publication', account).expect(200);
    await visit(account.username).expect(404);
    await read(account).expect(200);
  });
});
