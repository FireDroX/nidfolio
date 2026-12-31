import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { buffer } from 'node:stream/consumers';
import type { Readable } from 'node:stream';
import request from 'supertest';
import { type DataSource, EntityManager, type EntityTarget } from 'typeorm';
import type { CvProposal } from '../src/cv-imports/cv-proposal.interface.js';
import { CvImportDay } from '../src/cv-imports/entities/cv-import-day.entity.js';
import { CvImportVersion } from '../src/cv-imports/entities/cv-import-version.entity.js';
import { CvImport } from '../src/cv-imports/entities/cv-import.entity.js';
import { CvImportPurgeService } from '../src/cv-imports/services/cv-import-purge.service.js';
import { Link } from '../src/portfolios/entities/link.entity.js';
import { PathStep } from '../src/portfolios/entities/path-step.entity.js';
import { Portfolio } from '../src/portfolios/entities/portfolio.entity.js';
import { Skill } from '../src/portfolios/entities/skill.entity.js';
import { Project } from '../src/projects/entities/project.entity.js';
import { createPublicId } from '../src/projects/public-id.js';
import type { StorageService } from '../src/storage/services/storage.service.js';
import { User } from '../src/users/entities/user.entity.js';
import { CVS } from './fixtures/cvs.js';
import { createTestApp } from './support/create-test-app.js';
import { FakeGithub, profile } from './support/fake-github.js';
import { FakeWorkersAi } from './support/fake-workers-ai.js';
import { column, pdf } from './support/pdf.js';
import { readZip } from './support/read-zip.js';
import { signIn } from './support/sign-in.js';
import { openTestDatabase } from './support/test-database.js';
import { openTestStorage } from './support/test-storage.js';

const APP = 'http://app.localhost:5173';
const APP_HOST = 'app.localhost:5173';
const APPLY = '/api/cv-imports/apply';
const PROPOSAL_ROUTE = '/api/cv-imports/proposal';
const PREVIOUS = '/api/cv-imports/previous-version';
const RESTORE = '/api/cv-imports/previous-version/restore';
const HOUR_MS = 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * HOUR_MS;
const NOW = new Date(Math.floor(Date.now() / 1000) * 1000);
const PROPOSAL_EXPIRY = new Date(NOW.getTime() + 24 * HOUR_MS);
const ORDER = { position: 'ASC', id: 'ASC' } as const;

const PROPOSAL: CvProposal = {
  profile: {
    headline: { en: 'Web developer' },
    bio: { fr: 'Nouvelle bio', en: 'New bio' },
    about: null,
    location: 'Nantes',
  },
  links: [
    { kind: 'github', label: 'GitHub', url: 'https://github.com/camille' },
    { kind: 'website', label: 'Site', url: 'https://camille.example.com/' },
    { kind: 'other', label: 'Blog', url: 'https://blog.example.com/' },
  ],
  path: [
    {
      kind: 'education',
      title: { fr: 'BUT Informatique' },
      place: 'IUT Lyon 1',
      startedOn: '2025-09-01',
      endedOn: null,
      description: { fr: 'Deuxième année' },
      stack: ['React'],
    },
    {
      kind: 'next',
      title: { en: 'Internship' },
      place: null,
      startedOn: '2027-04-01',
      endedOn: null,
      description: null,
      stack: [],
    },
  ],
  skills: [
    { category: 'Web', name: 'Rust' },
    { category: 'Web', name: 'Cœur' },
    { category: 'Web', name: 'Coeur' },
    { category: 'Web', name: 'Straße' },
    { category: 'Web', name: 'Strasse' },
    { category: 'Web', name: 'Go' },
  ],
  projects: [
    {
      name: 'Game',
      description: { fr: 'Un jeu' },
      type: 'game',
      stack: ['Godot'],
      demoUrl: 'https://game.example.com/',
      repoUrl: 'https://github.com/camille/game',
    },
    {
      name: 'No address',
      description: {},
      type: null,
      stack: [],
      demoUrl: null,
      repoUrl: null,
    },
    {
      name: 'Tool',
      description: {},
      type: 'tool',
      stack: [],
      demoUrl: 'https://tool.example.com/',
      repoUrl: null,
    },
  ],
  toReview: [],
};

const PLACES = [{ index: 1, place: 'Nantes' }];

const EVERYTHING = {
  replace: ['profile', 'path', 'skills'],
  links: [1],
  projects: [{ index: 0 }],
  places: PLACES,
};

interface Student {
  id: number;
  githubId: number;
  email: string;
  access: string;
  portfolioId: number;
}

describe('CV import: apply and restore', () => {
  let app: NestExpressApplication;
  let database: DataSource;
  let storage: StorageService;
  let github: FakeGithub;
  let workersAi: FakeWorkersAi;
  let students = 0;
  let visitors = 0;

  function nextIp(): string {
    visitors += 1;
    return `10.78.${Math.floor(visitors / 250)}.${visitors % 250}`;
  }

  function api(
    method: 'get' | 'post' | 'patch' | 'delete',
    url: string,
    access?: string,
    target = app,
  ): request.Test {
    const test = request(target.getHttpServer())
      [method](url)
      .set('Host', APP_HOST)
      .set('Origin', APP)
      .set('X-Forwarded-For', nextIp());
    return access ? test.set('Cookie', access) : test;
  }

  function accessOf(githubId: number, email: string): Promise<string> {
    return signIn(
      app,
      github,
      profile(githubId, `cv-version-${githubId}`, email),
      nextIp(),
    );
  }

  async function createStudent(withPortfolio = true): Promise<Student> {
    students += 1;
    const githubId = 7900 + students;
    const email = `cv-version-${students}@example.org`;
    const access = await accessOf(githubId, email);
    const { id } = await database.manager.findOneByOrFail(User, { email });
    const student = { id, githubId, email, access, portfolioId: 0 };
    if (!withPortfolio) {
      return student;
    }
    await api('post', '/api/portfolio', access)
      .send({
        username: `cv-version-${students}`,
        template: 'signature',
        acceptsTerms: true,
      })
      .expect(201);
    const { id: portfolioId } = await database.manager.findOneByOrFail(
      Portfolio,
      { userId: id },
    );
    return { ...student, portfolioId };
  }

  function addProject(
    portfolioId: number,
    slug: string,
    position: number,
  ): Promise<unknown> {
    return database.manager.insert(Project, {
      publicId: createPublicId(),
      portfolioId,
      slug,
      source: 'link',
      name: slug,
      description: { fr: slug },
      stack: [],
      contributors: [],
      demoUrl: `https://example.org/${slug}`,
      position,
    });
  }

  function addLinks(portfolioId: number, count: number): Promise<unknown> {
    return database.manager.insert(
      Link,
      Array.from({ length: count }, (_, index) => ({
        portfolioId,
        kind: 'other' as const,
        label: `Extra ${index}`,
        url: `https://extra.example.org/${index}`,
        position: index + 2,
      })),
    );
  }

  async function createFilledStudent(): Promise<Student> {
    const student = await createStudent();
    const { portfolioId } = student;
    await database.manager.update(Portfolio, portfolioId, {
      headline: { fr: 'Ancienne accroche', en: 'Old headline' },
      bio: { fr: 'Ancienne bio' },
      about: { fr: 'À propos' },
      location: 'Lyon',
    });
    await database.manager.insert(Link, [
      {
        portfolioId,
        kind: 'website',
        label: 'Second',
        url: 'https://second.example.org/',
        position: 1,
      },
      {
        portfolioId,
        kind: 'github',
        label: 'First',
        url: 'https://github.com/camille',
        position: 0,
      },
    ]);
    await database.manager.insert(PathStep, [
      {
        portfolioId,
        kind: 'experience',
        title: { fr: 'Vendeuse', en: 'Sales assistant' },
        place: 'Lyon',
        startedOn: '2025-07-01',
        endedOn: '2025-08-31',
        description: null,
        stack: [],
        position: 1,
      },
      {
        portfolioId,
        kind: 'education',
        title: { fr: 'Baccalauréat' },
        place: 'Lycée',
        startedOn: null,
        endedOn: null,
        description: { fr: 'Mention bien' },
        stack: ['Python'],
        position: 0,
      },
    ]);
    await database.manager.insert(Skill, [
      { portfolioId, category: 'Langues', name: 'Anglais', position: 1 },
      { portfolioId, category: 'Web', name: 'HTML', position: 0 },
    ]);
    await addProject(portfolioId, 'game', 0);
    return student;
  }

  async function propose(
    { id }: Student,
    proposal = PROPOSAL,
    expiresAt = PROPOSAL_EXPIRY,
  ): Promise<void> {
    await database.manager.save(CvImport, {
      userId: id,
      lastCallAt: NOW,
      proposal,
      expiresAt,
    });
  }

  function apply(
    student: Student,
    choices: object,
    proposalExpiresAt = PROPOSAL_EXPIRY.toISOString(),
    target = app,
  ): request.Test {
    return api('post', APPLY, student.access, target).send({
      proposalExpiresAt,
      ...choices,
    });
  }

  function restore(student: Student, body: object = {}): request.Test {
    return api('post', RESTORE, student.access).send(body);
  }

  async function previousVersion({ access }: Student): Promise<unknown> {
    const response = await api('get', PREVIOUS, access).expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    return (response.body as { previousVersion: unknown }).previousVersion;
  }

  async function content({ portfolioId }: Student) {
    const where = { portfolioId };
    const { headline, bio, about, location, displayName } =
      await database.manager.findOneByOrFail(Portfolio, { id: portfolioId });
    const rows = async (entity: typeof Link | typeof PathStep | typeof Skill) =>
      (
        await database.manager.find<Link | PathStep | Skill>(entity, {
          where,
          order: ORDER,
        })
      ).map((row) => {
        const copy: Record<string, unknown> = { ...row };
        delete copy.id;
        delete copy.portfolioId;
        delete copy.position;
        return copy;
      });
    return {
      displayName,
      profile: { headline, bio, about, location },
      links: await rows(Link),
      pathSteps: await rows(PathStep),
      skills: await rows(Skill),
    };
  }

  function projectsOf({ portfolioId }: Student): Promise<Project[]> {
    return database.manager.find(Project, {
      where: { portfolioId },
      order: ORDER,
    });
  }

  async function tables(): Promise<unknown[]> {
    return Promise.all(
      [
        Portfolio,
        Link,
        PathStep,
        Skill,
        Project,
        CvImport,
        CvImportVersion,
      ].map((entity) => database.manager.find(entity)),
    );
  }

  function versionOf({ id }: Student): Promise<CvImportVersion | null> {
    return database.manager.findOneBy(CvImportVersion, { userId: id });
  }

  async function exportedData(access: string) {
    const response = await api('get', '/api/account/export', access)
      .buffer(true)
      .parse((stream, done) => {
        buffer(stream as unknown as Readable).then(
          (body) => done(null, body),
          (error: Error) => done(error, null),
        );
      })
      .expect(200);
    const entries = await readZip(response.body as Buffer);
    return JSON.parse(entries.get('data.json')!.toString()) as {
      previousVersion: Record<string, unknown> | null;
    };
  }

  function failWrite(method: 'update' | 'delete', target: EntityTarget) {
    const write = Reflect.get(EntityManager.prototype, method) as (
      ...args: unknown[]
    ) => Promise<never>;
    return vi
      .spyOn(
        EntityManager.prototype as unknown as Record<
          typeof method,
          typeof write
        >,
        method,
      )
      .mockImplementation(function (this: EntityManager, ...args) {
        return args[0] === target
          ? Promise.reject(new Error('Write failed'))
          : write.apply(this, args);
      });
  }

  async function empty(): Promise<void> {
    await database.manager.deleteAll(User);
    await database.manager.deleteAll(CvImportDay);
    await storage.deleteMany(await storage.listKeys('portfolios/'));
  }

  beforeAll(async () => {
    database = await openTestDatabase();
    storage = await openTestStorage();
    app = await createTestApp({
      origins: {},
      trustProxyHops: 1,
      workersAi: true,
    });
    await app.listen(0);
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    github = new FakeGithub();
    workersAi = new FakeWorkersAi();
    workersAi.answer = CVS[0].answer;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url === workersAi.url
        ? workersAi.fetch(url, init)
        : github.fetch(url, init),
    );
    await empty();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await empty();
    await app.close();
    await database.destroy();
  });

  it('requires a session and a portfolio on the three routes', async () => {
    await api('post', APPLY)
      .send({ proposalExpiresAt: '', links: [0] })
      .expect(401);
    await api('get', PREVIOUS).expect(401);
    await api('post', RESTORE).expect(401);

    const student = await createStudent(false);
    await propose(student);
    const responses = [
      await apply(student, { links: [0] }),
      await api('get', PREVIOUS, student.access),
      await restore(student),
    ];
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Portfolio not found' });
    }
  });

  it('adds only the chosen links and keeps every other section', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const before = await content(student);
    const projects = await projectsOf(student);

    const response = await apply(student, { links: [0, 2] });

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      appliedAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + WEEK_MS).toISOString(),
      modified: false,
    });
    expect(await content(student)).toEqual({
      ...before,
      links: [...before.links, PROPOSAL.links[2]],
    });
    expect(await projectsOf(student)).toEqual(projects);
    expect((await versionOf(student))?.content).toEqual({
      links: before.links,
    });
    expect(
      await database.manager.findOneBy(CvImport, { userId: student.id }),
    ).toEqual({
      userId: student.id,
      lastCallAt: NOW,
      proposal: null,
      expiresAt: null,
    });
  });

  it.each([
    ['profile', 'profile'],
    ['path', 'pathSteps'],
    ['skills', 'skills'],
  ] as const)(
    'replaces the %s alone and keeps the other sections',
    async (chosen, section) => {
      const student = await createFilledStudent();
      await propose(student);
      const before = await content(student);

      await apply(student, { replace: [chosen], places: PLACES }).expect(200);

      const after = await content(student);
      expect(after).toEqual({ ...before, [section]: after[section] });
      expect(after[section]).not.toEqual(before[section]);
      expect((await versionOf(student))?.content).toEqual({
        [section]: before[section],
      });
    },
  );

  it('writes the proposal in the default language, keeping what it leaves empty', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const before = await content(student);

    await apply(student, EVERYTHING).expect(200);

    expect(await content(student)).toEqual({
      displayName: before.displayName,
      profile: {
        headline: { fr: 'Web developer', en: 'Web developer' },
        bio: { fr: 'Nouvelle bio', en: 'New bio' },
        about: { fr: 'À propos' },
        location: 'Nantes',
      },
      links: [...before.links, PROPOSAL.links[1]],
      pathSteps: [
        PROPOSAL.path[0],
        {
          ...PROPOSAL.path[1],
          title: { fr: 'Internship', en: 'Internship' },
          place: 'Nantes',
        },
      ],
      skills: [
        { category: 'Web', name: 'Rust' },
        { category: 'Web', name: 'Cœur' },
        { category: 'Web', name: 'Straße' },
        { category: 'Web', name: 'Go' },
      ],
    });
  });

  it('only adds projects, with a typed address and a distinct slug', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const [existing] = await projectsOf(student);

    await apply(student, {
      projects: [
        { index: 1, demoUrl: 'https://typed.example.com/' },
        { index: 0 },
      ],
    }).expect(200);

    const [first, game, typed, ...others] = await projectsOf(student);
    expect(first).toEqual(existing);
    expect(others).toEqual([]);
    expect(game).toMatchObject({
      slug: `game-${game.publicId.slice(0, 8)}`,
      source: 'link',
      name: 'Game',
      description: { fr: 'Un jeu' },
      type: 'game',
      stack: ['Godot'],
      repoUrl: 'https://github.com/camille/game',
      demoUrl: 'https://game.example.com/',
      published: true,
      position: 1,
    });
    expect(typed).toMatchObject({
      slug: 'no-address',
      demoUrl: 'https://typed.example.com/',
      position: 2,
    });
  });

  it.each([
    [
      'the plan limit at the last project',
      { ...EVERYTHING, projects: [{ index: 0 }, { index: 2 }] },
      409,
      { error: 'Project limit reached' },
    ],
    [
      'a project without an address',
      { ...EVERYTHING, projects: [{ index: 0 }, { index: 1 }] },
      400,
      { error: 'Missing field', field: 'projects.1.demoUrl' },
    ],
    [
      'a step without a place',
      { ...EVERYTHING, places: [] },
      400,
      { error: 'Missing field', field: 'path.1.place' },
    ],
    [
      'too many links',
      { ...EVERYTHING, links: [1, 2] },
      400,
      { error: 'Too many links: 10 at most', field: 'links' },
    ],
    [
      'a link out of range',
      { ...EVERYTHING, links: [3] },
      400,
      { error: 'Invalid field', field: 'links' },
    ],
    [
      'the same project twice',
      { ...EVERYTHING, projects: [{ index: 0 }, { index: 0 }] },
      400,
      { error: 'Invalid field', field: 'projects' },
    ],
    [
      'an address that is not https',
      { projects: [{ index: 1, demoUrl: 'http://example.com' }] },
      400,
      { error: 'Invalid field', field: 'projects.1.demoUrl' },
    ],
    [
      'content of the client',
      { ...EVERYTHING, profile: { bio: { fr: 'Injected' } } },
      400,
      { error: 'Unknown field', field: 'profile' },
    ],
    ['nothing chosen', { places: PLACES }, 400, { error: 'Nothing to import' }],
  ])('refuses %s and changes nothing', async (_, choices, status, body) => {
    const student = await createFilledStudent();
    await propose(student);
    for (const [position, slug] of ['a', 'b', 'c'].entries()) {
      await addProject(student.portfolioId, slug, position + 1);
    }
    await addLinks(student.portfolioId, 7);
    const before = await tables();

    const response = await apply(student, choices);

    expect(response.status, JSON.stringify(response.body)).toBe(status);
    expect(response.body).toEqual(body);
    expect(await tables()).toEqual(before);
  });

  it('names the second chosen project when its typed address is refused', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const before = await tables();

    const response = await apply(student, {
      projects: [
        { index: 0 },
        { index: 1, demoUrl: 'https://a:b@example.com/' },
      ],
    }).expect(400);

    expect(response.body).toEqual({
      error: 'Invalid field',
      field: 'projects.1.demoUrl',
    });
    expect(await tables()).toEqual(before);
  });

  it('never erases a section with an empty one', async () => {
    const student = await createFilledStudent();
    await propose(student, { ...PROPOSAL, skills: [] });
    const before = await tables();

    const response = await apply(student, {
      replace: ['profile', 'skills'],
    }).expect(400);

    expect(response.body).toEqual({ error: 'Invalid field', field: 'replace' });
    expect(await tables()).toEqual(before);
  });

  it('writes everything in one transaction: a failed last write leaves nothing', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const student = await createFilledStudent();
    await propose(student);
    const before = await tables();
    const write = failWrite('update', CvImport);

    await apply(student, EVERYTHING).expect(500);

    expect(write).toHaveBeenCalledWith(
      CvImport,
      { userId: student.id },
      { proposal: null, expiresAt: null },
    );
    expect(await tables()).toEqual(before);
  });

  it('restores in one transaction: a failed last write leaves nothing', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const student = await createFilledStudent();
    await propose(student);
    const original = await content(student);
    const projects = await projectsOf(student);
    await apply(student, EVERYTHING).expect(200);
    const before = await tables();
    const write = failWrite('delete', CvImportVersion);

    await restore(student).expect(500);

    expect(write).toHaveBeenCalledWith(CvImportVersion, { userId: student.id });
    expect(await tables()).toEqual(before);
    write.mockRestore();
    await restore(student).expect(204);
    expect(await content(student)).toEqual(original);
    expect(await projectsOf(student)).toEqual(projects);
  });

  it('applies only the live proposal the student saw', async () => {
    const student = await createFilledStudent();
    const gone = {
      error: 'This proposal is no longer available, import the CV again',
      code: 'cv_proposal_not_found',
    };
    const refused = async (proposalExpiresAt?: string) => {
      const before = await tables();
      const response = await apply(student, { links: [1] }, proposalExpiresAt);
      expect(response.status).toBe(404);
      expect(response.body).toEqual(gone);
      expect(await tables()).toEqual(before);
    };

    await refused();
    await propose(student);
    await refused(new Date(PROPOSAL_EXPIRY.getTime() - 1000).toISOString());
    await propose(student, PROPOSAL, NOW);
    await refused(NOW.toISOString());
  });

  it('applies the proposal returned by an import', async () => {
    vi.setSystemTime(new Date(NOW.getTime() + 789));
    const student = await createFilledStudent();
    const upload = await api('post', '/api/cv-imports', student.access)
      .attach(
        'file',
        pdf([{ lines: column(40, CVS[0].text.split('\n')) }]),
        'cv.pdf',
      )
      .field('consent', 'true')
      .expect(201);
    const { expiresAt } = upload.body as { expiresAt: string };
    expect(expiresAt).toBe(PROPOSAL_EXPIRY.toISOString());

    await apply(student, { replace: ['skills'] }, expiresAt).expect(200);
  });

  it('reads back an expiry that apply accepts, then nothing once applied', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const read = async () =>
      (await api('get', PROPOSAL_ROUTE, student.access).expect(200)).body as {
        proposal: CvProposal | null;
        expiresAt: string;
      };

    const { proposal, expiresAt } = await read();
    expect(proposal).toEqual(PROPOSAL);
    await apply(student, { replace: ['skills'] }, expiresAt).expect(200);

    expect(await read()).toEqual({ proposal: null, expiresAt: null });
  });

  it('adds the projects once when the choices are sent twice', async () => {
    const student = await createFilledStudent();
    await propose(student);
    await apply(student, EVERYTHING).expect(200);
    const before = await tables();

    const again = await apply(student, EVERYTHING).expect(404);

    expect(again.body).toMatchObject({ code: 'cv_proposal_not_found' });
    expect(await tables()).toEqual(before);
  });

  it('adds the projects once when two requests arrive together', async () => {
    const student = await createFilledStudent();
    await propose(student);

    const responses = await Promise.all([
      apply(student, EVERYTHING),
      apply(student, EVERYTHING),
    ]);

    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
      [200, 404],
    );
    expect(await projectsOf(student)).toHaveLength(2);
  });

  it('restores the previous content in its order and removes the added projects', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const before = await content(student);
    const projects = await projectsOf(student);
    await apply(student, EVERYTHING).expect(200);

    expect(await previousVersion(student)).toEqual({
      appliedAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + WEEK_MS).toISOString(),
      modified: false,
    });
    await restore(student).expect(204);

    expect(await content(student)).toEqual(before);
    expect(await projectsOf(student)).toEqual(projects);
    expect(await versionOf(student)).toBeNull();
    expect(await previousVersion(student)).toBeNull();
    const again = await restore(student).expect(404);
    expect(again.body).toEqual({
      error: 'There is no previous version to restore',
      code: 'cv_previous_version_not_found',
    });
  });

  it('fills a default language chosen since the import, so that the profile can still be saved', async () => {
    const student = await createFilledStudent();
    await database.manager.update(Portfolio, student.portfolioId, {
      headline: { fr: 'Ancienne accroche' },
    });
    await propose(student);
    const original = await content(student);
    await apply(student, EVERYTHING).expect(200);
    await api('patch', '/api/portfolio/profile', student.access)
      .send({ defaultLocale: 'en' })
      .expect(200);

    await restore(student).expect(204);

    const [education, experience] = original.pathSteps;
    expect(await content(student)).toEqual({
      ...original,
      profile: {
        ...original.profile,
        headline: { fr: 'Ancienne accroche', en: 'Ancienne accroche' },
      },
      pathSteps: [
        { ...education, title: { fr: 'Baccalauréat', en: 'Baccalauréat' } },
        experience,
      ],
    });
    await api('patch', '/api/portfolio/profile', student.access)
      .send({ location: 'Paris' })
      .expect(200);
  });

  it('asks before losing content changed since the import', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const original = await content(student);
    await apply(student, EVERYTHING).expect(200);
    await database.manager.update(
      Skill,
      { portfolioId: student.portfolioId, name: 'Rust' },
      { name: 'Zig' },
    );

    expect(await previousVersion(student)).toMatchObject({ modified: true });
    const before = await tables();
    for (const body of [{}, { discardChanges: false }]) {
      const refused = await restore(student, body).expect(409);
      expect(refused.body).toEqual({
        error: 'Content changed since the import would be lost',
        code: 'cv_imported_content_changed',
      });
    }
    await restore(student, { discardChanges: 'yes' }).expect(400);
    expect(await tables()).toEqual(before);

    await restore(student, { discardChanges: true }).expect(204);
    expect(await content(student)).toEqual(original);
  });

  it('keeps the later edits of what the import never touched', async () => {
    const student = await createFilledStudent();
    await propose(student);
    const original = await content(student);
    await apply(student, { replace: ['skills'] }).expect(200);
    const { portfolioId } = student;
    await database.manager.update(Portfolio, portfolioId, {
      location: 'Paris',
    });
    await database.manager.delete(Link, { portfolioId });
    await database.manager.update(
      Project,
      { portfolioId, slug: 'game' },
      { name: 'Renamed' },
    );

    expect(await previousVersion(student)).toMatchObject({ modified: false });
    await restore(student).expect(204);

    expect(await content(student)).toEqual({
      ...original,
      profile: { ...original.profile, location: 'Paris' },
      links: [],
    });
    expect(await projectsOf(student)).toMatchObject([{ name: 'Renamed' }]);
  });

  it('counts an edited added project, not a deleted one', async () => {
    const student = await createFilledStudent();
    await propose(student);
    await apply(student, { projects: [{ index: 2 }] }).expect(200);
    const where = { portfolioId: student.portfolioId, slug: 'tool' };

    await database.manager.update(Project, where, { featured: true });
    expect(await previousVersion(student)).toMatchObject({ modified: true });
    await restore(student).expect(409);

    await database.manager.delete(Project, where);
    expect(await previousVersion(student)).toMatchObject({ modified: false });
    await restore(student).expect(204);
  });

  it('keeps an added project that received a file, without touching the storage', async () => {
    const student = await createFilledStudent();
    await propose(student);
    await apply(student, { projects: [{ index: 0 }, { index: 2 }] }).expect(
      200,
    );
    const [, withFile] = await projectsOf(student);
    const folder = `portfolios/${student.portfolioId}/projects/${withFile.publicId}`;
    const imageKey = `${folder}/image-0a1b2c3d4e5f.webp`;
    await storage.upload(imageKey, Buffer.from('image'), 'image/webp');
    await database.manager.update(Project, withFile.id, { imageKey });
    const kept = await database.manager.findOneByOrFail(Project, {
      id: withFile.id,
    });
    const keys = await storage.listKeys('portfolios/');
    const appStorage = app.get<StorageService>('StorageService');
    const calls = [
      vi.spyOn(appStorage, 'listKeys'),
      vi.spyOn(appStorage, 'listObjects'),
      vi.spyOn(appStorage, 'deleteMany'),
      vi.spyOn(appStorage, 'upload'),
      vi.spyOn(appStorage, 'uploadFile'),
    ];

    await restore(student).expect(204);

    expect((await projectsOf(student)).map(({ slug }) => slug)).toEqual([
      'game',
      kept.slug,
    ]);
    expect((await projectsOf(student))[1]).toEqual(kept);
    for (const call of calls) {
      expect(call).not.toHaveBeenCalled();
    }
    expect(await storage.listKeys('portfolios/')).toEqual(keys);
  });

  it('keeps one version per account, that of the last import', async () => {
    const student = await createFilledStudent();
    await propose(student);
    await apply(student, { replace: ['skills'] }).expect(200);
    const imported = await content(student);
    await propose(student);
    await apply(student, { replace: ['profile'] }).expect(200);

    expect(await database.manager.count(CvImportVersion)).toBe(1);
    await restore(student).expect(204);

    expect(await content(student)).toEqual(imported);
  });

  it('forgets the previous version after seven days', async () => {
    const [student, recent] = [
      await createFilledStudent(),
      await createFilledStudent(),
    ];
    await propose(student);
    await apply(student, { replace: ['skills'] }).expect(200);
    vi.setSystemTime(new Date(NOW.getTime() + HOUR_MS));
    recent.access = await accessOf(recent.githubId, recent.email);
    await propose(recent);
    await apply(recent, { replace: ['skills'] }).expect(200);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    vi.setSystemTime(new Date(NOW.getTime() + WEEK_MS - 1000));
    student.access = await accessOf(student.githubId, student.email);
    expect(await previousVersion(student)).not.toBeNull();
    await app.get(CvImportPurgeService).run();
    expect(await versionOf(student)).not.toBeNull();

    vi.setSystemTime(new Date(NOW.getTime() + WEEK_MS));
    expect(await previousVersion(student)).toBeNull();
    await restore(student, { discardChanges: true }).expect(404);
    expect((await exportedData(student.access)).previousVersion).toBeNull();
    await app.get(CvImportPurgeService).run();

    expect(await versionOf(student)).toBeNull();
    expect(await versionOf(recent)).not.toBeNull();
  });

  it('puts the previous version in the export of its account only', async () => {
    const student = await createFilledStudent();
    const other = await createFilledStudent();
    await propose(student);
    const before = await content(student);
    await apply(student, {
      replace: ['skills'],
      projects: [{ index: 2 }],
    }).expect(200);
    const [, added] = await projectsOf(student);

    expect((await exportedData(student.access)).previousVersion).toEqual({
      appliedAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + WEEK_MS).toISOString(),
      content: { skills: before.skills },
      addedProjects: [added.publicId],
    });
    expect((await exportedData(other.access)).previousVersion).toBeNull();
  });

  it('erases the previous version with the account', async () => {
    const student = await createFilledStudent();
    await propose(student);
    await apply(student, EVERYTHING).expect(200);
    const { username } = await database.manager.findOneByOrFail(Portfolio, {
      id: student.portfolioId,
    });

    await api('delete', '/api/account', student.access)
      .send({ confirmation: username })
      .expect(204);

    expect(await database.manager.count(CvImportVersion)).toBe(0);
  });

  it('never shows nor restores the version of another account', async () => {
    const student = await createFilledStudent();
    const other = await createFilledStudent();
    await propose(student);
    await apply(student, EVERYTHING).expect(200);
    await propose(student);
    const before = await tables();

    expect(await previousVersion(other)).toBeNull();
    await restore(other, { discardChanges: true }).expect(404);
    await apply(other, EVERYTHING).expect(404);

    expect(await tables()).toEqual(before);
  });

  it('applies and restores when the import is turned off', async () => {
    const off = await createTestApp({ origins: {}, trustProxyHops: 1 });
    await off.listen(0);
    try {
      const student = await createFilledStudent();
      await propose(student);
      const before = await content(student);

      const read = await api('get', PROPOSAL_ROUTE, student.access, off).expect(
        200,
      );
      expect(read.body).toMatchObject({ proposal: PROPOSAL });
      await apply(
        student,
        EVERYTHING,
        PROPOSAL_EXPIRY.toISOString(),
        off,
      ).expect(200);
      await api('get', PREVIOUS, student.access, off).expect(200);
      await api('post', RESTORE, student.access, off).expect(204);

      expect(await content(student)).toEqual(before);
    } finally {
      await off.close();
    }
    expect(workersAi.requests).toEqual([]);
  });
});
