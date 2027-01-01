import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import type { ProjectBundleResponseDto } from '../src/projects/dto/project-bundle-response.dto.js';
import { Report } from '../src/reports/entities/report.entity.js';
import { TURNSTILE_VERIFY_URL } from '../src/reports/services/turnstile.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { TypeOrmUsersRepository } from '../src/users/persistence/typeorm.users.repository.js';
import { ViewsService } from '../src/views/services/views.service.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { FakeTurnstile } from './support/fake-turnstile.js';
import { picture } from './support/images.js';
import { openSession } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { buildZip } from './support/zip-builder.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const SITE = 'http://localhost:3000';
const SITE_HOST = 'localhost:3000';
const FOREIGN = 'https://evil.example';
const PROJECTS = '/api/portfolio/projects';
const BUNDLE = `${PROJECTS}/bundle`;
const UNKNOWN_PROJECT = 'aaaaaaaaaaaaaaaa';
const REFUSAL = { error: 'Too many requests' };
const SIGN_IN_REFUSED = `${APP}/login?error=rate_limited`;
const FILE_COUNT = 400;
const BROWSER_CONNECTIONS = 6;
const HEAVY_TIMEOUT = 60_000;

interface Student {
  id: number;
  username: string;
  access: string;
  refresh: string;
}

interface FileRequest {
  method?: 'get' | 'head' | 'options';
  target?: NestExpressApplication;
}

type Send = (index: number) => request.Test;
type StudentSend = (
  student: Student,
  ip: string,
  index: number,
) => request.Test;

describe('rate limits', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let github: FakeGithub;
  let turnstile: FakeTurnstile;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.88.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'put' | 'delete',
    url: string,
    { ip = nextIp(), cookie = '', target = app } = {},
  ): request.Test {
    const test = request(target.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', ip);
    return cookie ? test.set('Cookie', cookie) : test;
  }

  function view(ip: string, username = 'nobody'): request.Test {
    return request(app.getHttpServer())
      .post(`/_views/${username}`)
      .set('Host', SITE_HOST)
      .set('Origin', SITE)
      .set('X-Forwarded-For', ip);
  }

  function projectFile(
    publicId: string,
    path: string,
    ip: string,
    { method = 'get', target = app }: FileRequest = {},
  ): request.Test {
    return request(target.getHttpServer())
      [method](`/${path}`)
      .set('Host', `${publicId}.projects.localhost:3000`)
      .set('X-Forwarded-For', ip);
  }

  async function createStudent(ip = nextIp()): Promise<Student> {
    students += 1;
    const username = `limited-${students}`;
    const email = `${username}@example.org`;
    const session = await openSession(
      app,
      github,
      profile(8800 + students, username, email),
      ip,
    );
    const { id } = await database.manager.findOneByOrFail(User, { email });
    return { id, username, ...session };
  }

  async function createPortfolio(student: Student, ip: string): Promise<void> {
    await api('post', '/api/portfolio', { ip, cookie: student.access })
      .send({
        username: student.username,
        template: 'signature',
        acceptsTerms: true,
      })
      .expect(201);
  }

  async function uploadProject(
    student: Student,
    ip: string,
    files: Record<string, string>,
  ): Promise<string> {
    const archive = buildZip(
      Object.entries(files).map(([name, content]) => ({
        name,
        content,
        method: 0,
      })),
    );
    const response = await api('post', BUNDLE, { ip, cookie: student.access })
      .field('project', JSON.stringify({ name: 'Orbite' }))
      .attach('file', archive, 'game.zip');
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return (response.body as ProjectBundleResponseDto).project.publicId;
  }

  async function publish(student: Student, ip: string): Promise<void> {
    await api('put', '/api/portfolio/publication', {
      ip,
      cookie: student.access,
    }).expect(200);
  }

  async function statuses(count: number, send: Send): Promise<number[]> {
    const answers: number[] = [];
    for (let index = 0; index < count; index++) {
      answers.push((await send(index)).status);
    }
    return answers;
  }

  function expectRefusal(response: request.Response, windowSeconds: number) {
    expect(response.status).toBe(429);
    expect(response.body).toEqual(REFUSAL);
    const delay = Number(response.headers['retry-after']);
    expect(delay).toBeGreaterThan(windowSeconds - 60);
    expect(delay).toBeLessThanOrEqual(windowSeconds);
  }

  async function emptyContent(): Promise<void> {
    await database.manager.deleteAll(Report);
    await database.manager.deleteAll(User);
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    app = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await app.listen(0);
    await emptyContent();
  });

  beforeEach(() => {
    github = new FakeGithub();
    turnstile = new FakeTurnstile();
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url === TURNSTILE_VERIFY_URL
        ? turnstile.fetch(init)
        : github.fetch(url, init),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await emptyContent();
    await app.close();
    await database.destroy();
  });

  const signedIn = (
    method: 'get' | 'post' | 'put' | 'delete',
    url: string,
    student: Student,
    ip: string,
  ) => api(method, url, { ip, cookie: student.access });

  const projectUploads = [
    ['post', BUNDLE],
    ['put', `${PROJECTS}/${UNKNOWN_PROJECT}/bundle`],
    ['post', `${BUNDLE}/github`],
    ['put', `${PROJECTS}/${UNKNOWN_PROJECT}/bundle/github`],
  ] as const;

  const imageUploads = [
    '/api/portfolio/avatar',
    `${PROJECTS}/${UNKNOWN_PROJECT}/image`,
  ];

  it.each<[string, number, number, number, StudentSend]>([
    [
      'the API with a session',
      300,
      60,
      1,
      (student, ip) => signedIn('get', '/api/templates', student, ip),
    ],
    [
      'the username check',
      60,
      60,
      1,
      (student, ip) =>
        signedIn('get', '/api/portfolio/username-availability', student, ip),
    ],
    [
      'the account deletion',
      5,
      60,
      1,
      (student, ip) =>
        signedIn('delete', '/api/account', student, ip).send({
          confirmation: 'wrong',
        }),
    ],
    [
      'the project uploads, the four routes together',
      10,
      3600,
      projectUploads.length,
      (student, ip, index) => {
        const [method, url] = projectUploads[index % projectUploads.length];
        return signedIn(method, url, student, ip).send({});
      },
    ],
    [
      'the GitHub imports',
      30,
      3600,
      1,
      (student, ip) =>
        signedIn('post', `${PROJECTS}/github`, student, ip).send({}),
    ],
    [
      'the GitHub folders',
      30,
      60,
      1,
      (student, ip) =>
        signedIn('get', `${PROJECTS}/github/abc/folders`, student, ip),
    ],
    [
      'the image uploads, avatar and pictures together',
      30,
      3600,
      imageUploads.length,
      (student, ip, index) =>
        signedIn(
          'put',
          imageUploads[index % imageUploads.length],
          student,
          ip,
        ).send({}),
    ],
    [
      'the previews',
      30,
      60,
      1,
      (student, ip) =>
        signedIn('post', '/api/portfolio/preview', student, ip).send({
          unknown: true,
        }),
    ],
    [
      'the feedback messages',
      10,
      3600,
      1,
      (student, ip) => signedIn('post', '/api/feedback', student, ip).send({}),
    ],
    [
      'the CV imports',
      30,
      3600,
      1,
      (student, ip) =>
        signedIn('post', '/api/cv-imports', student, ip).send({}),
    ],
    [
      'the CV generations',
      30,
      3600,
      1,
      (student, ip) => signedIn('get', '/api/portfolio/cv/pdf', student, ip),
    ],
  ])(
    'limits %s to %i per account',
    async (_, limit, windowSeconds, routes, send) => {
      const address = nextIp();
      const student = await createStudent();
      const other = await createStudent();

      const allowed = await statuses(limit, (index) =>
        send(student, address, index),
      );
      for (const status of allowed) {
        expect([200, 400, 404]).toContain(status);
      }

      for (let route = 0; route < routes; route++) {
        expectRefusal(await send(student, address, route), windowSeconds);
        expectRefusal(await send(student, nextIp(), route), windowSeconds);
      }
      const neighbour = await send(other, address, 0);
      expect([200, 400, 404]).toContain(neighbour.status);
    },
  );

  const publicRoutes: [string, number, number, number, (ip: string) => Send][] =
    [
      [
        'the API without a session',
        300,
        60,
        200,
        (ip) => () => api('get', '/api/health', { ip }),
      ],
      [
        'the reports',
        10,
        3600,
        400,
        (ip) => () => api('post', '/api/reports', { ip }).send({}),
      ],
      ['the views', 120, 60, 204, (ip) => () => view(ip)],
    ];

  it.each(publicRoutes)(
    'limits %s to %i per address',
    async (_, limit, windowSeconds, status, from) => {
      const address = nextIp();

      expect(await statuses(limit, from(address))).toEqual(
        Array<number>(limit).fill(status),
      );

      expectRefusal(await from(address)(0), windowSeconds);
      expect((await from(nextIp())(0)).status).toBe(status);
    },
  );

  function forge(test: request.Test, real: string, index: number) {
    const fake = `198.51.100.${index % 250}`;
    switch (index % 5) {
      case 0:
        return test.set('X-Forwarded-For', `${fake}, ${real}`);
      case 1:
        return test.set({
          'X-Forwarded-For': [fake, real],
        });
      case 2:
        return test.set('X-Real-IP', fake);
      case 3:
        return test.set('Forwarded', `for=${fake}`);
      default:
        return test.set('CF-Connecting-IP', fake);
    }
  }

  async function expectNoNewQuota(
    limit: number,
    real: string,
    send: () => request.Test,
  ): Promise<void> {
    const allowed = await statuses(limit, (index) =>
      forge(send(), real, index),
    );
    expect(allowed).not.toContain(429);
    const beyond = await statuses(5, (index) => forge(send(), real, index));
    expect(beyond).toEqual(Array<number>(5).fill(429));
  }

  it.each(publicRoutes)(
    'gives no new quota to a forged address on %s',
    async (_, limit, _window, _status, from) => {
      const real = nextIp();
      await expectNoNewQuota(limit, real, () => from(real)(0));
    },
  );

  function expectSignInRefusal(response: request.Response): void {
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(SIGN_IN_REFUSED);
    expect(response.headers['content-type']).not.toContain('json');
    expect(response.headers['retry-after']).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  }

  describe('the sign-in', () => {
    const signIn = (ip: string) => api('get', '/api/auth/github', { ip });

    async function expectAllowed(count: number, send: Send): Promise<void> {
      for (let index = 0; index < count; index++) {
        const { status, headers } = await send(index);
        expect(status).toBe(302);
        expect(headers.location).not.toBe(SIGN_IN_REFUSED);
      }
    }

    it('goes back to the sign-in page beyond 60 requests a minute', async () => {
      const address = nextIp();

      await expectAllowed(60, () => signIn(address));

      for (const url of ['/api/auth/github', '/api/auth/github/callback']) {
        expectSignInRefusal(await api('get', url, { ip: address }));
      }
      await expectAllowed(1, () => signIn(nextIp()));
    });

    it('gives no new quota to a forged address', async () => {
      const real = nextIp();

      await expectAllowed(60, (index) => forge(signIn(real), real, index));

      for (let index = 0; index < 5; index++) {
        expectSignInRefusal(await forge(signIn(real), real, index));
      }
    });

    it(
      'lets thirty students of one school sign up in the same minute',
      async () => {
        const school = nextIp();

        await Promise.all(
          Array.from({ length: 30 }, async (_, index) => {
            const username = `school-${index}`;
            const anonymous = await api('get', '/api/auth/me', { ip: school });
            expect(anonymous.status).toBe(401);
            await api('post', '/api/auth/refresh', { ip: school }).expect(401);
            const { access } = await openSession(
              app,
              github,
              profile(9900 + index, username, `${username}@example.org`),
              school,
            );
            const session = { ip: school, cookie: access };
            await api('get', '/api/auth/me', session).expect(200);
            await api(
              'get',
              `/api/portfolio/username-availability?username=${username}`,
              session,
            ).expect(200, { status: 'available' });
            await api('post', '/api/portfolio', session)
              .send({ username, template: 'signature', acceptsTerms: true })
              .expect(201);
          }),
        );

        expectSignInRefusal(await signIn(school));
      },
      HEAVY_TIMEOUT,
    );
  });

  describe('writes refused for their origin', () => {
    const report = (ip: string) =>
      api('post', '/api/reports', { ip }).send({
        portfolio: 'nobody',
        reason: 'phishing',
        turnstileToken: turnstile.issue(),
      });

    it('leave the report quota alone and end on the API limit', async () => {
      const address = nextIp();
      const foreign = () => report(address).set('Origin', FOREIGN);

      expect(await statuses(10, foreign)).toEqual(Array<number>(10).fill(403));

      const accepted = await report(address).expect(204);
      expect(accepted.headers['x-ratelimit-remaining-report']).toBe('9');
      expect(accepted.headers['x-ratelimit-remaining']).toBe('289');
      expect(await statuses(289, foreign)).toEqual(
        Array<number>(289).fill(403),
      );
      expectRefusal(await foreign(), 60);
    });

    it('count on the address even with a session', async () => {
      const student = await createStudent();
      const address = nextIp();
      const preview = () =>
        api('post', '/api/portfolio/preview', {
          ip: address,
          cookie: student.access,
        });
      const findById = vi.spyOn(TypeOrmUsersRepository.prototype, 'findById');
      const foreign = () => preview().set('Origin', FOREIGN);

      expect(await statuses(300, foreign)).toEqual(
        Array<number>(300).fill(403),
      );
      expectRefusal(await foreign(), 60);
      expect(findById).not.toHaveBeenCalled();

      const own = await preview().send({});
      expect(own.status).toBe(404);
      expect(own.headers['x-ratelimit-remaining']).toBe('299');
      expect(own.headers['x-ratelimit-remaining-preview']).toBe('29');
    });

    it('leave the view quota alone and record nothing', async () => {
      const address = nextIp();
      const record = vi.spyOn(ViewsService.prototype, 'record');

      expect(
        await statuses(130, () => view(address).set('Origin', FOREIGN)),
      ).toEqual(Array<number>(130).fill(403));
      await request(app.getHttpServer())
        .post('/_VIEWS/nobody')
        .set('Host', SITE_HOST)
        .set('Origin', FOREIGN)
        .set('X-Forwarded-For', address)
        .expect(403);
      expect(record).not.toHaveBeenCalled();

      const accepted = await view(address).expect(204);
      expect(accepted.headers['x-ratelimit-remaining-view']).toBe('119');
    });
  });

  describe('invalid sessions', () => {
    const me = (cookie: string, ip: string) =>
      api('get', '/api/auth/me', { ip, cookie });

    async function expectCountedOnAddress(
      cookie: string,
      ip: string,
      remaining: number,
    ): Promise<void> {
      const response = await me(cookie, ip);
      expect(response.status).toBe(401);
      expect(response.headers['x-ratelimit-remaining']).toBe(`${remaining}`);
    }

    async function expectUntouchedQuota(access: string): Promise<void> {
      const response = await me(access, nextIp());
      expect(response.status).toBe(200);
      expect(response.headers['x-ratelimit-remaining']).toBe('299');
    }

    const forged = (access: string) =>
      `${access.slice(0, access.lastIndexOf('.'))}.${'A'.repeat(43)}`;

    it('counts a forged token on the address', async () => {
      const student = await createStudent();
      const address = nextIp();

      await expectCountedOnAddress(forged(student.access), address, 299);
      await expectCountedOnAddress(forged(student.access), address, 298);

      await expectUntouchedQuota(student.access);
    });

    it('counts an expired token on the address', async () => {
      const student = await createStudent();
      const address = nextIp();

      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(Date.now() + 16 * 60_000);
      await expectCountedOnAddress(student.access, address, 299);
      vi.useRealTimers();

      await expectUntouchedQuota(student.access);
    });

    it('counts a revoked session on the address', async () => {
      const student = await createStudent();
      const address = nextIp();
      await api('post', '/api/auth/logout', {
        cookie: student.access,
      }).expect(204);

      await expectCountedOnAddress(student.access, address, 299);

      const email = `${student.username}@example.org`;
      const { access } = await openSession(
        app,
        github,
        profile(8800 + students, student.username, email),
        nextIp(),
      );
      await expectUntouchedQuota(access);
    });

    it('counts a deleted account on the address', async () => {
      const student = await createStudent();
      const address = nextIp();
      await database.manager.delete(User, student.id);

      await expectCountedOnAddress(student.access, address, 299);
    });

    it.each<[string, (student: Student) => Promise<unknown>]>([
      [
        'a revoked session',
        ({ access }) =>
          api('post', '/api/auth/logout', { cookie: access }).expect(204),
      ],
      ['a deleted account', ({ id }) => database.manager.delete(User, id)],
    ])(
      'reads the database once for %s, even over the limit',
      async (_, end) => {
        const student = await createStudent();
        const neighbour = await createStudent();
        const address = nextIp();
        await end(student);
        const findById = vi.spyOn(TypeOrmUsersRepository.prototype, 'findById');

        const allowed = await statuses(300, () => me(student.access, address));
        expect(new Set(allowed)).toEqual(new Set([401]));
        expectRefusal(await me(student.access, address), 60);
        expect(findById.mock.calls).toEqual([[student.id]]);

        await me(neighbour.access, address).expect(200);
      },
    );

    it('accepts a new sign-in after a revocation', async () => {
      const student = await createStudent();
      const address = nextIp();
      await api('post', '/api/auth/logout', {
        cookie: student.access,
      }).expect(204);
      const allowed = await statuses(300, () => me(student.access, address));
      expect(new Set(allowed)).toEqual(new Set([401]));

      const email = `${student.username}@example.org`;
      const { access } = await openSession(
        app,
        github,
        profile(8800 + students, student.username, email),
        nextIp(),
      );

      await me(access, address).expect(200);
      expectRefusal(await me(student.access, address), 60);
    });

    it('refuses them beyond the limit of the address', async () => {
      const student = await createStudent();
      const gone = await createStudent();
      await database.manager.delete(User, gone.id);
      const address = nextIp();
      const cookies = [forged(student.access), gone.access, ''];

      const allowed = await statuses(300, (index) =>
        me(cookies[index % cookies.length], address),
      );
      expect(new Set(allowed)).toEqual(new Set([401]));
      for (const cookie of cookies) {
        expectRefusal(await me(cookie, address), 60);
      }
      await expectUntouchedQuota(student.access);
    });
  });

  describe('playable projects', () => {
    const files = Object.fromEntries(
      Array.from({ length: FILE_COUNT - 1 }, (_, index) => [
        `assets/file-${index}.js`,
        `export default ${index};`,
      ]),
    );
    const paths = ['index.html', ...Object.keys(files)];
    let publicId: string;

    beforeAll(async () => {
      github = new FakeGithub();
      vi.stubGlobal('fetch', github.fetch);
      const student = await createStudent();
      const ip = nextIp();
      await createPortfolio(student, ip);
      publicId = await uploadProject(student, ip, {
        'index.html': '<title>Orbite</title>',
        ...files,
      });
      await publish(student, ip);
      vi.unstubAllGlobals();
    }, HEAVY_TIMEOUT);

    it(
      'loads several hundred files twice in a row from one address',
      async () => {
        const address = nextIp();
        for (let visit = 0; visit < 2; visit++) {
          const pending = [...paths];
          const answers: number[] = [];
          await Promise.all(
            Array.from({ length: BROWSER_CONNECTIONS }, async () => {
              for (let path = pending.pop(); path; path = pending.pop()) {
                answers.push(
                  (await projectFile(publicId, path, address)).status,
                );
              }
            }),
          );
          expect(answers).toEqual(Array<number>(FILE_COUNT).fill(200));
        }
      },
      HEAVY_TIMEOUT,
    );

    describe('beyond their limit', () => {
      let limited: NestExpressApplication;

      beforeAll(async () => {
        limited = await createTestApp({
          origins: {},
          trustProxyHops: 1,
          rateLimits: {
            projectFiles: { limit: 10, windowMs: 60_000, by: 'address' },
          },
        });
        await limited.listen(0);
      });

      afterAll(() => limited.close());

      it('refuses every method with a plain text that is not kept', async () => {
        const address = nextIp();
        const send = (method: 'get' | 'head' | 'options') =>
          projectFile(publicId, 'index.html', address, {
            method,
            target: limited,
          });
        const methods = ['get', 'head', 'options'] as const;
        const allowed = await statuses(10, (index) => send(methods[index % 3]));
        expect(allowed).not.toContain(429);

        const refused = await send('get');
        expect(refused.status).toBe(429);
        expect(refused.text).toBe('Too many requests');
        expect(refused.headers['content-type']).toContain('text/plain');
        expect(refused.headers['cache-control']).toBe('no-store');
        expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
        for (const method of ['head', 'options'] as const) {
          expect((await send(method)).status).toBe(429);
        }
        await projectFile(publicId, 'index.html', nextIp(), {
          target: limited,
        }).expect(200);
      });

      it('gives no new quota to a forged address', async () => {
        const real = nextIp();
        await expectNoNewQuota(10, real, () =>
          projectFile(publicId, 'index.html', real, { target: limited }),
        );
      });
    });
  });

  it(
    'lets several students behind one address work',
    async () => {
      const school = nextIp();
      const group: Student[] = [];
      for (let index = 0; index < 4; index++) {
        group.push(await createStudent(school));
      }
      const image = await picture('png');

      await Promise.all(
        group.map(async (student) => {
          const cookie = student.access;
          await createPortfolio(student, school);
          await uploadProject(student, school, {
            'index.html': '<title>Mine</title>',
          });
          await api('put', '/api/portfolio/avatar', { ip: school, cookie })
            .attach('file', image, 'me.png')
            .expect(204);
          await api('post', '/api/portfolio/preview', { ip: school, cookie })
            .send({})
            .expect(201);
          const answers = await statuses(100, () =>
            api('get', '/api/portfolio', { ip: school, cookie }),
          );
          expect(new Set(answers)).toEqual(new Set([200]));
        }),
      );
    },
    HEAVY_TIMEOUT,
  );

  it('writes no address in the database or in the logs', async () => {
    const addresses = ['198.51.100.213', '2001:db8:5eed:cafe::77'];
    const output: string[] = [];
    const record = (...line: unknown[]) => {
      output.push(line.map(String).join(' '));
    };
    for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(record);
    }
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation(record);
    }
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        record(chunk);
        return true;
      });
    }
    new Logger('rate-limits').log('captured');
    process.stdout.write('written');

    const owner = await createStudent(addresses[0]);
    await createPortfolio(owner, addresses[0]);
    await publish(owner, addresses[0]);
    for (const ip of addresses) {
      await view(ip, owner.username).expect(204);
      const report = () =>
        api('post', '/api/reports', { ip }).send({
          portfolio: owner.username,
          reason: 'phishing',
          turnstileToken: turnstile.issue(),
        });
      await report().expect(204);
      await statuses(9, report);
      await report().expect(429);
      await statuses(60, () => api('get', '/api/auth/github', { ip }));
      expectSignInRefusal(await api('get', '/api/auth/github', { ip }));
      await api('get', '/api/auth/me', { ip, cookie: 'accessToken=x' }).expect(
        401,
      );
    }

    const tables = await database.query<{ name: string }[]>(
      'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()',
    );
    const rows: unknown[] = [];
    for (const { name } of tables) {
      const found = await database.query<object[]>(`SELECT * FROM \`${name}\``);
      rows.push(...found.flatMap((row) => Object.values(row) as unknown[]));
    }
    const stored = rows.map(String).join('\n');
    vi.restoreAllMocks();

    expect(stored).toContain(owner.username);
    expect(output).toEqual(expect.arrayContaining(['captured', 'written']));
    for (const address of ['198.51.100.213', '2001:db8:5eed:cafe']) {
      expect(stored).not.toContain(address);
      expect(output.join('\n')).not.toContain(address);
    }
  });
});
