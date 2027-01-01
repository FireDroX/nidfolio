import { ConfigService } from '@nestjs/config';
import { METHODS } from 'node:http';
import request from 'supertest';
import { CvImportVersion } from '../../src/cv-imports/entities/cv-import-version.entity.js';
import { CvImport } from '../../src/cv-imports/entities/cv-import.entity.js';
import { Portfolio } from '../../src/portfolios/entities/portfolio.entity.js';
import { createPublicId } from '../../src/projects/public-id.js';
import { repository } from '../support/fake-github.js';
import {
  fileForm,
  MULTIPART_TYPE,
  multipart,
  type Part,
} from '../support/multipart.js';
import { picture } from '../support/images.js';
import { column, pdf } from '../support/pdf.js';
import { buildZip } from '../support/zip-builder.js';
import {
  APP,
  APP_HOST,
  openSecurityApp,
  projectHost,
  type Method,
  type SecurityApp,
  type Site,
  SITE,
  SITE_HOST,
  type Snapshot,
} from './support/security-app.js';

const UNKNOWN = '/api/nothing';
const SITE_PREFIX = '/_site';
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const PASS_THROUGH = [
  '/_site',
  '/_site/*path',
  '/_projects',
  '/_projects/*path',
];
const PREVIEW_CATCH_ALL = 'PreviewPagesController.notFound';
const OAUTH_CALLBACK = '/api/auth/github/callback';
const CV_EXPIRY = new Date(Math.floor(Date.now() / 1000 + 86_400) * 1000);

interface RouteLayer {
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: { name: string }[];
  };
}

interface Route {
  method: string;
  path: string;
  handlers: string[];
}

interface Write {
  access: 'owner' | 'admin' | 'session' | 'public';
  status: number;
  other: number;
  anonymous?: number;
  bare?: true;
  changesNothing?: true;
  records?: 'reports' | 'daily_views';
  prepare?: (victim: Site) => unknown;
  ids?: (victim: Site) => Record<string, number | string>;
  json?: (victim: Site) => object;
  form?: () => Promise<Buffer> | Buffer;
}

function archive(): Buffer {
  return buildZip([{ name: 'index.html', content: '<title>New</title>' }]);
}

async function imageForm(): Promise<Buffer> {
  return fileForm(await picture('png', 60, 40));
}

function cvForm(): Buffer {
  const lines = column(40, [
    'Camille Exemple',
    'Développeuse à la recherche d’un stage de fin d’études',
    'Réalisation d’une application de réservation en ligne',
  ]);
  return multipart(
    { name: 'file', filename: 'cv.pdf', content: pdf([{ lines }]) },
    { name: 'consent', content: 'true' },
  );
}

function projectForm(): Buffer {
  const project: Part = { name: 'project', content: '{"name":"Added"}' };
  return multipart(project, {
    name: 'file',
    filename: 'game.zip',
    content: archive(),
  });
}

describe('write routes', () => {
  let security: SecurityApp;

  const repositoryId = ({ githubId }: Site) => githubId * 10;
  const game = (victim: Site) => ({ ':publicId': victim.game });
  const step = (victim: Site) => ({ ':id': victim.pathSteps[0] });
  const skill = (victim: Site) => ({ ':id': victim.skills[0] });
  const portfolio = (victim: Site) => ({ ':id': victim.portfolioId });

  function publishRepository(victim: Site): void {
    security.github.addRepositories(
      repository(repositoryId(victim), victim.githubId, {
        tree: ['docs/index.html'],
        archive: buildZip([
          { name: 'repo-1a2b/' },
          { name: 'repo-1a2b/docs/index.html', content: '<title>Docs</title>' },
        ]),
      }),
    );
  }

  function addCvProposal({ id }: Site) {
    return security.database.manager.insert(CvImport, {
      userId: id,
      lastCallAt: new Date(),
      proposal: {
        profile: { headline: null, bio: null, about: null, location: null },
        links: [],
        path: [],
        skills: [{ category: 'Web', name: 'Rust' }],
        projects: [],
        toReview: [],
      },
      expiresAt: CV_EXPIRY,
    });
  }

  function addCvVersion({ id }: Site) {
    return security.database.manager.insert(CvImportVersion, {
      userId: id,
      appliedAt: new Date(),
      expiresAt: CV_EXPIRY,
      content: { skills: [{ category: 'Web', name: 'Before' }] },
      applied: { projects: [] },
    });
  }

  function change(victim: Site, changes: Partial<Pick<Portfolio, 'status'>>) {
    return security.database.manager.update(
      Portfolio,
      victim.portfolioId,
      changes,
    );
  }

  const WRITES: Record<string, Write> = {
    'DELETE /api/account': {
      access: 'owner',
      status: 204,
      other: 400,
      json: (victim) => ({ confirmation: victim.username }),
    },
    'POST /api/admin/reports/:id/resolve': {
      access: 'admin',
      status: 200,
      other: 404,
      ids: (victim) => ({ ':id': victim.reportId }),
      json: () => ({ outcome: 'dismissed' }),
    },
    'POST /api/admin/feedback/:id/resolve': {
      access: 'admin',
      status: 200,
      other: 404,
      ids: (victim) => ({ ':id': victim.feedbackId }),
    },
    'PUT /api/admin/portfolios/:id/suspension': {
      access: 'admin',
      status: 200,
      other: 404,
      ids: portfolio,
      json: () => ({ reason: 'Phishing' }),
    },
    'DELETE /api/admin/portfolios/:id/suspension': {
      access: 'admin',
      status: 200,
      other: 404,
      prepare: (victim) => change(victim, { status: 'suspended' }),
      ids: portfolio,
    },
    'POST /api/auth/refresh': {
      access: 'session',
      status: 204,
      other: 204,
      changesNothing: true,
    },
    'POST /api/auth/logout': {
      access: 'session',
      status: 204,
      other: 204,
      anonymous: 204,
    },
    'POST /api/cv-imports': {
      access: 'session',
      status: 201,
      other: 201,
      form: cvForm,
    },
    'POST /api/cv-imports/apply': {
      access: 'owner',
      status: 200,
      other: 404,
      prepare: addCvProposal,
      json: () => ({
        proposalExpiresAt: CV_EXPIRY.toISOString(),
        replace: ['skills'],
      }),
    },
    'POST /api/cv-imports/previous-version/restore': {
      access: 'owner',
      status: 204,
      other: 404,
      prepare: addCvVersion,
    },
    'POST /api/feedback': {
      access: 'session',
      status: 204,
      other: 204,
      json: () => ({ message: 'Stuck here', page: '/projects' }),
    },
    'POST /api/portfolio': {
      access: 'owner',
      status: 201,
      other: 409,
      bare: true,
      json: (victim) => ({
        username: `fresh-${victim.githubId}`,
        template: 'signature',
        acceptsTerms: true,
      }),
    },
    'PATCH /api/portfolio/appearance': {
      access: 'owner',
      status: 200,
      other: 200,
      json: () => ({ template: 'minimal' }),
    },
    'PUT /api/portfolio/publication': {
      access: 'owner',
      status: 200,
      other: 200,
      prepare: (victim) => change(victim, { status: 'draft' }),
    },
    'DELETE /api/portfolio/publication': {
      access: 'owner',
      status: 200,
      other: 200,
    },
    'PUT /api/portfolio/cv': {
      access: 'owner',
      status: 200,
      other: 200,
      json: () => ({
        title: { fr: 'Développeuse web' },
        phone: '+33 6 12 34 56 78',
        projects: null,
      }),
    },
    'PUT /api/portfolio/link-copy': {
      access: 'owner',
      status: 204,
      other: 204,
    },
    'PATCH /api/portfolio/profile': {
      access: 'owner',
      status: 200,
      other: 200,
      json: () => ({ displayName: 'Changed' }),
    },
    'PUT /api/portfolio/availability': {
      access: 'owner',
      status: 200,
      other: 200,
      json: () => ({ lookingFor: 'internship' }),
    },
    'DELETE /api/portfolio/availability': {
      access: 'owner',
      status: 200,
      other: 200,
    },
    'PUT /api/portfolio/links': {
      access: 'owner',
      status: 200,
      other: 200,
      json: () => ({ links: [] }),
    },
    'PUT /api/portfolio/avatar': {
      access: 'owner',
      status: 204,
      other: 204,
      form: imageForm,
    },
    'DELETE /api/portfolio/avatar': {
      access: 'owner',
      status: 204,
      other: 204,
    },
    'POST /api/portfolio/preview': {
      access: 'owner',
      status: 201,
      other: 201,
      changesNothing: true,
      json: () => ({}),
    },
    'POST /api/portfolio/path-steps': {
      access: 'owner',
      status: 201,
      other: 201,
      json: () => ({
        kind: 'education',
        title: { fr: 'Licence' },
        place: 'Lyon',
      }),
    },
    'PUT /api/portfolio/path-steps/order': {
      access: 'owner',
      status: 200,
      other: 400,
      json: (victim) => ({ pathSteps: [...victim.pathSteps].reverse() }),
    },
    'PATCH /api/portfolio/path-steps/:id': {
      access: 'owner',
      status: 200,
      other: 404,
      ids: step,
      json: () => ({ place: 'Lyon' }),
    },
    'DELETE /api/portfolio/path-steps/:id': {
      access: 'owner',
      status: 204,
      other: 404,
      ids: step,
    },
    'POST /api/portfolio/skills': {
      access: 'owner',
      status: 201,
      other: 201,
      json: () => ({ category: 'Web', name: 'Rust' }),
    },
    'PUT /api/portfolio/skills/order': {
      access: 'owner',
      status: 200,
      other: 400,
      json: (victim) => ({ skills: [...victim.skills].reverse() }),
    },
    'PATCH /api/portfolio/skills/:id': {
      access: 'owner',
      status: 200,
      other: 404,
      ids: skill,
      json: () => ({ name: 'Go' }),
    },
    'DELETE /api/portfolio/skills/:id': {
      access: 'owner',
      status: 204,
      other: 404,
      ids: skill,
    },
    'POST /api/portfolio/projects': {
      access: 'owner',
      status: 201,
      other: 201,
      json: () => ({
        source: 'link',
        name: 'Added',
        demoUrl: 'https://example.com/added',
      }),
    },
    'PUT /api/portfolio/projects/order': {
      access: 'owner',
      status: 200,
      other: 400,
      json: (victim) => ({ projects: [victim.linked, victim.game] }),
    },
    'PATCH /api/portfolio/projects/:publicId': {
      access: 'owner',
      status: 200,
      other: 404,
      ids: game,
      json: () => ({ name: 'Renamed' }),
    },
    'DELETE /api/portfolio/projects/:publicId': {
      access: 'owner',
      status: 204,
      other: 404,
      ids: game,
    },
    'PUT /api/portfolio/projects/:publicId/image': {
      access: 'owner',
      status: 200,
      other: 404,
      ids: game,
      form: imageForm,
    },
    'DELETE /api/portfolio/projects/:publicId/image': {
      access: 'owner',
      status: 204,
      other: 404,
      ids: game,
    },
    'POST /api/portfolio/projects/bundle': {
      access: 'owner',
      status: 201,
      other: 201,
      form: projectForm,
    },
    'PUT /api/portfolio/projects/:publicId/bundle': {
      access: 'owner',
      status: 200,
      other: 404,
      ids: game,
      form: () => fileForm(archive()),
    },
    'DELETE /api/portfolio/projects/:publicId/bundle': {
      access: 'owner',
      status: 204,
      other: 404,
      ids: game,
    },
    'POST /api/portfolio/projects/bundle/github': {
      access: 'owner',
      status: 201,
      other: 404,
      prepare: publishRepository,
      json: (victim) => ({
        project: { name: 'Docs' },
        repositoryId: repositoryId(victim),
        folder: 'docs',
      }),
    },
    'PUT /api/portfolio/projects/:publicId/bundle/github': {
      access: 'owner',
      status: 200,
      other: 404,
      prepare: publishRepository,
      ids: game,
      json: (victim) => ({
        repositoryId: repositoryId(victim),
        folder: 'docs',
      }),
    },
    'POST /api/portfolio/projects/github': {
      access: 'owner',
      status: 201,
      other: 404,
      prepare: publishRepository,
      json: (victim) => ({ repositories: [repositoryId(victim)] }),
    },
    'POST /api/reports': {
      access: 'public',
      status: 204,
      other: 204,
      records: 'reports',
      json: (victim) => ({
        portfolio: victim.username,
        project: 'game',
        reason: 'phishing',
        turnstileToken: security.turnstile.issue(),
      }),
    },
    'POST /_site/_views/:username': {
      access: 'public',
      status: 204,
      other: 204,
      records: 'daily_views',
      ids: (victim) => ({ ':username': victim.username }),
    },
  };

  function discoverRoutes(): Route[] {
    const { router } = security.app.getHttpAdapter().getInstance() as {
      router: { stack: RouteLayer[] };
    };
    return router.stack.flatMap(({ route }) => {
      if (!route) {
        return [];
      }
      const path = route.path.replace(/(?<=.)\/$/, '');
      const handlers = route.stack.map(({ name }) => name);
      if (
        PASS_THROUGH.includes(path) &&
        handlers.every((name) => name === '<anonymous>')
      ) {
        return [];
      }
      const methods = route.methods._all
        ? METHODS
        : Object.keys(route.methods).map((method) => method.toUpperCase());
      return methods.map((method) => ({ method, path, handlers }));
    });
  }

  function isPreviewCatchAll({ handlers }: Route): boolean {
    return handlers.every((name) => name === PREVIEW_CATCH_ALL);
  }

  function fill(path: string, ids: Record<string, number | string>): string {
    return path.replace(/:\w+/g, (name) => String(ids[name] ?? name));
  }

  function address(key: string, victim: Site) {
    const [verb, path] = key.split(' ');
    const method = verb.toLowerCase() as Method;
    const url = fill(path, WRITES[key].ids?.(victim) ?? {});
    return url.startsWith(SITE_PREFIX)
      ? {
          method,
          url: url.slice(SITE_PREFIX.length),
          host: SITE_HOST,
          right: SITE,
        }
      : { method, url, host: APP_HOST, right: APP };
  }

  async function send(
    key: string,
    victim: Site,
    { cookie, origin }: { cookie?: string; origin?: string | null } = {},
  ): Promise<request.Response> {
    const { json, form } = WRITES[key];
    const { method, url, host, right } = address(key, victim);
    const test = security.api(method, url, {
      cookie,
      host,
      origin: origin === undefined ? right : origin,
    });
    if (form) {
      return test.set('Content-Type', MULTIPART_TYPE).send(await form());
    }
    return json ? test.send(json(victim)) : test;
  }

  function otherOrigins(right: string, publicId: string): (string | null)[] {
    const { protocol, hostname, port } = new URL(right);
    return [
      null,
      'null',
      right === SITE ? APP : SITE,
      `http://${projectHost(publicId)}`,
      `http://${publicId}.localhost:3000`,
      `${protocol}//sibling.localhost:${port}`,
      `https://${hostname}:${port}`,
      `${protocol}//${hostname}:${Number(port) + 1}`,
      `${protocol}//${hostname}`,
      `${right}/`,
      `${right}.evil.example`,
    ];
  }

  async function expectUnknownRoute(
    response: request.Response,
    key: string,
    victim: Site,
    cookie?: string,
  ): Promise<void> {
    const { method, url } = address(key, victim);
    const unknown = await security.api(method, UNKNOWN, { cookie });
    expect(response.status).toBe(404);
    expect(response.body).toEqual(
      JSON.parse(JSON.stringify(unknown.body).replace(UNKNOWN, url)),
    );
  }

  function expectOnlyRecords(
    before: Snapshot,
    after: Snapshot,
    table: 'reports' | 'daily_views',
    { portfolioId }: Site,
  ): void {
    const { [table]: was, ...untouched } = before.rows;
    const { [table]: is, ...rest } = after.rows;
    expect({ rows: rest, files: after.files }).toEqual({
      rows: untouched,
      files: before.files,
    });
    const added = is.filter((row) => !was.includes(row));
    expect(added).toHaveLength(1);
    expect(JSON.parse(added[0])).toMatchObject({ portfolio_id: portfolioId });
    if (table === 'reports') {
      expect(is).toEqual([...was, ...added].sort());
      return;
    }
    const views = (row: string) => (JSON.parse(row) as { views: number }).views;
    expect(is).toHaveLength(1);
    expect(views(added[0])).toBe(was.length === 0 ? 1 : views(was[0]) + 1);
  }

  async function expectSignedIn({ cookie }: Site): Promise<void> {
    await security.api('get', '/api/auth/me', { cookie }).expect(200);
  }

  beforeAll(async () => {
    security = await openSecurityApp();
  });

  afterAll(async () => {
    await security.close();
  });

  describe('coverage', () => {
    it('covers every write route of the running application', () => {
      const discovered = discoverRoutes()
        .filter(
          (route) =>
            !READ_METHODS.includes(route.method) && !isPreviewCatchAll(route),
        )
        .map(({ method, path }) => `${method} ${path}`);
      expect([...new Set(discovered)].sort()).toEqual(
        Object.keys(WRITES).sort(),
      );
    });

    it('has exactly two public writes, the views and the reports', () => {
      const open = Object.entries(WRITES)
        .filter(([, { access }]) => access === 'public')
        .map(([key]) => key);
      expect(open).toEqual([
        'POST /api/reports',
        'POST /_site/_views/:username',
      ]);
    });
  });

  describe.each(Object.entries(WRITES))('%s', (key, write) => {
    let victim: Site;
    let attacker: Site;
    let admin: { cookie: string } | undefined;

    beforeAll(async () => {
      await security.reset();
      victim = write.bare
        ? ((await security.createAccount()) as Site)
        : await security.createSite();
      attacker = await security.createSite();
      admin =
        write.access === 'admin'
          ? await security.createAccount({ admin: true })
          : undefined;
      await write.prepare?.(victim);
    });

    it('is refused or has only its documented effect without a session', async () => {
      const before = await security.snapshot();
      const response = await send(key, victim);
      if (write.access === 'admin') {
        await expectUnknownRoute(response, key, victim);
      } else {
        const fallback = write.access === 'public' ? write.status : 401;
        expect(response.status).toBe(write.anonymous ?? fallback);
      }
      const after = await security.snapshot();
      if (write.records) {
        expectOnlyRecords(before, after, write.records, victim);
      } else {
        expect(after).toEqual(before);
      }
    });

    it('is refused with 403 from any origin but its own, changing nothing', async () => {
      const { right } = address(key, victim);
      const { cookie } = admin ?? victim;
      const origins = otherOrigins(right, victim.game ?? createPublicId());
      const before = await security.snapshot();
      const answers: unknown[] = [];
      for (const origin of origins) {
        const response = await send(key, victim, { cookie, origin });
        answers.push([origin, response.status, response.headers['set-cookie']]);
      }
      expect(answers).toEqual(
        origins.map((origin) => [origin, 403, undefined]),
      );
      expect(await security.snapshot()).toEqual(before);
    });

    it('cannot touch the data of an account from the session of another', async () => {
      const { cookie } = attacker;
      const before = await security.snapshot();
      const own = await security.snapshotOf(victim);
      const response = await send(key, victim, { cookie });
      if (write.access === 'admin') {
        await expectUnknownRoute(response, key, victim, cookie);
      } else {
        expect(response.status, JSON.stringify(response.body)).toBe(
          write.other,
        );
      }
      if (write.records) {
        const after = await security.snapshot();
        expectOnlyRecords(before, after, write.records, victim);
      } else if (write.other >= 400) {
        expect(await security.snapshot()).toEqual(before);
      } else {
        expect(await security.snapshotOf(victim)).toEqual(own);
      }
      await expectSignedIn(victim);
    });

    it('succeeds for its rightful caller with the right origin', async () => {
      const before = await security.snapshot();
      const response = await send(key, victim, {
        cookie: (admin ?? victim).cookie,
      });
      expect(response.status, JSON.stringify(response.body)).toBe(write.status);
      const after = await security.snapshot();
      if (write.changesNothing) {
        expect(after).toEqual(before);
      } else {
        expect(after).not.toEqual(before);
      }
    });
  });

  describe('the preview catch-all', () => {
    const catchAll = () => discoverRoutes().filter(isPreviewCatchAll);

    it('is the only route declared for every method', () => {
      const everyMethod = discoverRoutes().filter(
        ({ method }) => method === 'CONNECT',
      );
      expect(everyMethod.filter((route) => !isPreviewCatchAll(route))).toEqual(
        [],
      );
      expect([...new Set(everyMethod.map(({ path }) => path))]).toEqual([
        '/_site/_preview/:token',
        '/_site/_preview/:token/{*path}',
      ]);
    });

    it('answers 404 to every write method on a live preview and changes nothing', async () => {
      await security.reset();
      const victim = await security.createSite();
      const base = await security.createPreview(victim);
      const methods = [...new Set(catchAll().map(({ method }) => method))]
        .filter((method) => ![...READ_METHODS, 'CONNECT'].includes(method))
        .map((method) => method.toLowerCase());
      expect(methods).toEqual(
        expect.arrayContaining(['post', 'put', 'patch', 'delete']),
      );
      const before = await security.snapshot();
      const server = request(security.app.getHttpServer()) as unknown as Record<
        string,
        (url: string) => request.Test
      >;
      const answers: string[] = [];
      const expected: string[] = [];
      for (const method of methods) {
        for (const url of [base, `${base}/projects/game`, `${base}/other`]) {
          const { status } = await server[method](url)
            .set('Host', SITE_HOST)
            .set('Origin', SITE)
            .set('Cookie', victim.cookie);
          answers.push(`${method} ${url} ${status}`);
          expected.push(`${method} ${url} 404`);
        }
      }
      expect(answers).toEqual(expected);
      expect(await security.snapshot()).toEqual(before);
      await security.open(base).expect(200);
    });
  });

  describe('read routes', () => {
    it('change nothing, the GitHub callback protected by its state being the only exception', async () => {
      await security.reset();
      const victim = await security.createSite();
      const admin = await security.createAccount({ admin: true });
      publishRepository(victim);
      const token = (await security.createPreview(victim)).split('/')[2];
      const common = {
        ':publicId': victim.game,
        ':username': victim.username,
        ':slug': 'game',
        ':token': token,
        ':template': 'signature',
        ':repositoryId': repositoryId(victim),
        ':page': 1,
      };
      const special: Record<string, string> = {
        '/api/portfolio/path-steps/:id': `/api/portfolio/path-steps/${victim.pathSteps[0]}`,
        '/api/portfolio/skills/:id': `/api/portfolio/skills/${victim.skills[0]}`,
        '/api/portfolio/cv/pdf': '/api/portfolio/cv/pdf?lang=fr',
        '/api/portfolio/username-availability': `/api/portfolio/username-availability?username=${victim.username}`,
        '/_site/assets/platform/*path': '/_site/assets/platform/views.js',
        '/_site/assets/templates/:slug/*path':
          '/_site/assets/templates/signature/style.css',
        '/_projects/:publicId/*path': `/_projects/${victim.game}/game.js`,
        '/_site/{*path}': '/_site/nobody/nothing',
      };
      const statuses: Record<string, number> = {
        '/api/auth/github': 302,
        '/_site/{*path}': 404,
      };
      const paths = new Set(
        discoverRoutes()
          .filter(
            (route) => route.method === 'GET' && !isPreviewCatchAll(route),
          )
          .map(({ path }) => path),
      );
      expect(paths).toContain(OAUTH_CALLBACK);
      paths.delete(OAUTH_CALLBACK);
      security.app.get(ConfigService).set('EXAMPLE_PORTFOLIO', victim.username);
      const before = await security.snapshot();

      for (const path of paths) {
        const url = special[path] ?? fill(path, common);
        expect(url, `unknown parameters in ${path}`).not.toMatch(/[:*{]/);
        const [, project, rest] =
          /^\/_projects\/([a-z0-9]{16})(.*)$/.exec(url) ?? [];
        const test = project
          ? security.open(rest || '/', projectHost(project))
          : url.startsWith(SITE_PREFIX)
            ? security.open(url.slice(SITE_PREFIX.length) || '/')
            : security.open(url, APP_HOST);
        const { cookie } = url.startsWith('/api/admin/') ? admin : victim;
        const { status } = await test.set('Cookie', cookie).buffer(true);
        expect(status, path).toBe(statuses[path] ?? 200);
        expect(await security.snapshot(), path).toEqual(before);
      }
    }, 60_000);
  });
});
