import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RATE_LIMITS } from '../../src/common/rate-limits/rate-limits.js';
import { Plan } from '../../src/plans/entities/plan.entity.js';
import { fileForm, MULTIPART_TYPE, multipart } from '../support/multipart.js';
import {
  TRAPPED,
  type TrappedArchive,
  withIndex,
} from '../support/trapped-archives.js';
import { buildZip, zeroBomb } from '../support/zip-builder.js';
import {
  openSecurityApp,
  projectHost,
  type SecurityApp,
  type Site,
} from './support/security-app.js';

const PROJECTS = '/api/portfolio/projects';
const SIZE_CODES = ['archive_too_large', 'extracted_too_large'];
const MEGABYTE = 1024 * 1024;

interface Attempt {
  name: string;
  zip: Buffer;
  status: number;
  code?: string;
  file?: string;
}

function toAttempt({ name, zip, code, file }: TrappedArchive): Attempt {
  const status = SIZE_CODES.includes(code) ? 413 : 400;
  return { name, zip, status, code, file: file ?? undefined };
}

describe('trapped archives sent through the upload routes', () => {
  const previousTemporary = process.env.TMPDIR;
  let temporary: string;
  let security: SecurityApp;
  let site: Site;
  let plans: Plan[];

  function createFrom(zip: Buffer) {
    return security
      .api('post', `${PROJECTS}/bundle`, { cookie: site.cookie })
      .set('Content-Type', MULTIPART_TYPE)
      .send(
        multipart(
          { name: 'project', content: '{"name":"Trapped"}' },
          { name: 'file', filename: 'game.zip', content: zip },
        ),
      );
  }

  function replaceWith(zip: Buffer) {
    return security
      .api('put', `${PROJECTS}/${site.game}/bundle`, { cookie: site.cookie })
      .set('Content-Type', MULTIPART_TYPE)
      .send(fileForm(zip));
  }

  const ROUTES = {
    'the creation': createFrom,
    'the replacement': replaceWith,
  };

  async function served(): Promise<string> {
    const response = await security
      .open('/', projectHost(site.game))
      .expect(200);
    return response.text;
  }

  async function expectRefused(attempts: Attempt[]): Promise<void> {
    const state = await security.snapshot();
    const page = await served();
    const answers: unknown[] = [];
    const expected: unknown[] = [];
    for (const { name, zip, status, code, file } of attempts) {
      for (const [route, send] of Object.entries(ROUTES)) {
        const response = await send(zip);
        const body = response.body as { code?: string; file?: string };
        answers.push({
          name,
          route,
          status: response.status,
          code: body.code,
          file: body.file,
        });
        expected.push({ name, route, status, code, file });
      }
    }
    expect(answers).toEqual(expected);
    expect(await security.snapshot()).toEqual(state);
    expect(await served()).toBe(page);
    expect(await readdir(temporary)).toEqual([]);
  }

  function lowerBundleLimit(maxBundleBytes: number) {
    return security.database.manager.update(
      Plan,
      { code: 'free' },
      { maxBundleBytes: String(maxBundleBytes) },
    );
  }

  beforeAll(async () => {
    temporary = await mkdtemp(join(tmpdir(), 'security-archives-'));
    process.env.TMPDIR = temporary;
    security = await openSecurityApp(
      {},
      { projectUpload: { ...RATE_LIMITS.projectUpload, limit: 1_000 } },
    );
    plans = await security.database.manager.find(Plan);
    site = await security.createSite();
  });

  afterEach(async () => {
    for (const { code, ...limits } of plans) {
      await security.database.manager.update(Plan, { code }, limits);
    }
  });

  afterAll(async () => {
    await security?.close();
    if (previousTemporary === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previousTemporary;
    }
    await rm(temporary, { recursive: true, force: true });
  });

  const groups = Object.entries(TRAPPED).map(
    ([group, archives]) =>
      [
        group.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`),
        archives,
      ] as const,
  );

  it.each(groups)(
    'refuses the trapped archives (%s) on creation and replacement, keeping nothing',
    async (_, archives) => {
      await expectRefused(archives.map(toAttempt));
    },
  );

  it('stops a decompression bomb at the unpacked size of the plan', async () => {
    await lowerBundleLimit(MEGABYTE);
    const zip = withIndex(await zeroBomb('zeros.bin', 20));
    expect(zip.length).toBeLessThan(MEGABYTE);
    await expectRefused([
      {
        name: 'a bomb',
        zip,
        status: 413,
        code: 'extracted_too_large',
      },
    ]);
  });

  it('refuses an archive over the size allowed by the plan', async () => {
    const zip = withIndex({
      name: 'big.bin',
      content: Buffer.alloc(MEGABYTE),
      method: 0,
    });
    await lowerBundleLimit(MEGABYTE);
    await expectRefused([
      {
        name: 'a large archive',
        zip,
        status: 413,
        code: 'archive_too_large',
      },
    ]);
  });

  it('refuses more than 2000 files', async () => {
    const entries = Array.from({ length: 2000 }, (_, index) => ({
      name: `${index}.txt`,
    }));
    await expectRefused([
      {
        name: '2001 files',
        zip: withIndex(...entries),
        status: 400,
        code: 'too_many_files',
      },
    ]);
  });

  it('refuses a path over 255 bytes', async () => {
    const name = `${'a'.repeat(252)}.txt`;
    await expectRefused([
      {
        name: 'a long path',
        zip: withIndex({ name, content: 'x' }),
        status: 400,
        code: 'path_too_long',
        file: name.slice(0, 200),
      },
    ]);
  });

  it('accepts a valid archive on both routes', async () => {
    const zip = buildZip([
      { name: 'index.html', content: '<title>Sound</title>' },
    ]);
    await createFrom(zip).expect(201);
    await replaceWith(zip).expect(200);
    expect(await served()).toContain('<title>Sound</title>');
    expect(await readdir(temporary)).toEqual([]);
  });
});
