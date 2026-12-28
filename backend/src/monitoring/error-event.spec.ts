import type { Request } from 'express';
import {
  buildErrorEvent,
  buildReportEvent,
  describeError,
  transactionOf,
} from './error-event.js';

const CONTEXT = { release: '1.2.3', environment: 'test' };
const COOKIE = 'accessToken=cookie-value';
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.c2lnbmF0dXJl';
const EMAIL = 'grace@example.org';
const IPV4 = '203.0.113.7';
const IPV6 = '2001:db8::7';
const TYPED = 'my private words';
const PRIVATE = [COOKIE, 'cookie-value', JWT, EMAIL, IPV4, IPV6, TYPED];
const FAKE_FRAMES = [
  `    at ${EMAIL} (/app/${IPV4}:1:1)`,
  `    at ${JWT} (${process.cwd()}/src/${EMAIL}.ts:1:1)`,
  `    at handler (${process.cwd()}/src/${IPV4}.ts:2:2)`,
  `    at ${process.cwd()}/src/cookie-value.ts:3:3`,
].join('\n');

function hostileError(): Error {
  const error = new Error(
    `${COOKIE} ${JWT} ${EMAIL} ${IPV4} ${IPV6} ${TYPED}\n${FAKE_FRAMES}`,
    { cause: new Error(`${TYPED} ${EMAIL}`) },
  );
  error.name = `Error ${EMAIL} ${TYPED}`;
  return Object.assign(error, {
    code: JWT,
    cookie: COOKIE,
    token: JWT,
    email: EMAIL,
    ip: [IPV4, IPV6],
    body: { text: TYPED },
    sqlMessage: `Duplicate entry '${EMAIL}'`,
  });
}

function eventFor(error: unknown, transaction = 'GET /things/:id') {
  return buildErrorEvent({ error, transaction, ...CONTEXT });
}

describe('describeError', () => {
  it('keeps the type, the code and the frames of the repository', () => {
    const { type, code, frames } = describeError(
      Object.assign(new TypeError('boom'), { code: 'ER_NO_SUCH_TABLE' }),
    );
    expect(type).toBe('TypeError');
    expect(code).toBe('ER_NO_SUCH_TABLE');
    expect(frames.at(-1)).toEqual({
      filename: 'backend/src/monitoring/error-event.spec.ts',
      lineno: expect.any(Number) as number,
      colno: expect.any(Number) as number,
      in_app: true,
    });
  });

  it('reads each kind of frame, oldest first, and drops the others', () => {
    const error = new Error('boom');
    const root = process.cwd().replace(/\/backend$/, '');
    error.stack = [
      'Error: boom',
      `    at async Service.run [as start] (${root}/backend/src/a.ts:1:2)`,
      `    at new Thing (file://${root}/backend/dist/b.js:3:4)`,
      `    at ${root}/node_modules/.pnpm/x@1/node_modules/@nestjs/core/c.js:5:6`,
      '    at async node:internal/timers:7:8',
      '    at Promise.all (index 0)',
      '    at handle (<anonymous>)',
      '    at outside (/elsewhere/secret.js:1:1)',
      '    at relative (src/a.ts:1:1)',
      `    at {weird} (${root}/backend/src/d.ts:9:10)`,
    ].join('\n');
    expect(describeError(error).frames).toEqual([
      { filename: 'backend/src/d.ts', lineno: 9, colno: 10, in_app: true },
      {
        filename: 'node:internal/timers',
        lineno: 7,
        colno: 8,
        in_app: false,
      },
      {
        filename: 'node_modules/@nestjs/core/c.js',
        lineno: 5,
        colno: 6,
        in_app: false,
      },
      {
        function: 'new Thing',
        filename: 'backend/dist/b.js',
        lineno: 3,
        colno: 4,
        in_app: true,
      },
      {
        function: 'Service.run [as start]',
        filename: 'backend/src/a.ts',
        lineno: 1,
        colno: 2,
        in_app: true,
      },
    ]);
  });

  it('keeps the 50 innermost frames', () => {
    const error = new Error('boom');
    const file = `${process.cwd()}/src/a.ts`;
    error.stack = [
      'Error: boom',
      ...Array.from(
        { length: 60 },
        (_, line) => `    at ${file}:${line + 1}:1`,
      ),
    ].join('\n');
    const { frames } = describeError(error);
    expect(frames).toHaveLength(50);
    expect(frames.at(-1)?.lineno).toBe(1);
    expect(frames[0].lineno).toBe(50);
  });

  it('sends no frame when the message changed after creation', () => {
    const error = new Error(`first\n${FAKE_FRAMES}`);
    expect(error.stack).toContain(FAKE_FRAMES);
    error.message = 'second';
    expect(describeError(error).frames).toEqual([]);
  });

  it('stops at the message of a nested error', () => {
    const error = new Error('outer');
    const frame = `    at run (${process.cwd()}/src/a.ts:1:2)`;
    error.stack = [
      'Error: outer',
      frame,
      `Caused by: Error: ${TYPED}`,
      FAKE_FRAMES,
      frame,
    ].join('\n');
    expect(describeError(error).frames).toEqual([
      {
        function: 'run',
        filename: 'backend/src/a.ts',
        lineno: 1,
        colno: 2,
        in_app: true,
      },
    ]);
    error.stack = `Error: outer\nCaused by: ${TYPED}\n${FAKE_FRAMES}`;
    expect(describeError(error).frames).toEqual([]);
  });

  it('sends no frame when the message is not a text', () => {
    const error = Object.assign(new Error('boom'), { message: 42 });
    expect(describeError(error).frames).toEqual([]);
  });

  it('takes the code of the first error of a group', () => {
    const refused = Object.assign(new Error('no'), { code: 'ECONNREFUSED' });
    expect(describeError(new AggregateError([refused]))).toMatchObject({
      type: 'AggregateError',
      code: 'ECONNREFUSED',
    });
  });

  it.each(['NoSuchKey', 'ER_DUP_ENTRY'])('keeps the code %s', (code) => {
    expect(describeError(Object.assign(new Error(), { code })).code).toBe(code);
  });

  it.each([42, 'lowercase', JWT, EMAIL, 'Two Words', `A${'b'.repeat(64)}`])(
    'drops the code %j',
    (code) => {
      expect(
        describeError(Object.assign(new Error(), { code })).code,
      ).toBeNull();
    },
  );

  it.each([
    [TYPED, 'string'],
    [{ name: EMAIL, code: 'ECONNREFUSED' }, 'object'],
    [undefined, 'undefined'],
    [null, 'object'],
  ])('says only the kind of the value %j', (value, type) => {
    expect(describeError(value)).toEqual({ type, code: null, frames: [] });
  });
});

describe('buildErrorEvent', () => {
  it('sends nothing that was typed or that identifies someone', () => {
    const event = eventFor(hostileError());
    const serialized = JSON.stringify(event);
    for (const secret of PRIVATE) {
      expect(serialized).not.toContain(secret);
    }
    expect(event.exception?.values[0]).toMatchObject({
      type: 'Error',
      value: '',
    });
    expect(
      event.exception?.values[0].stacktrace?.frames.length,
    ).toBeGreaterThan(0);
  });

  it('has only the allowed fields', () => {
    const event = eventFor(
      Object.assign(new Error('boom'), { code: 'ECONNRESET' }),
    );
    expect(Object.keys(event).sort()).toEqual([
      'environment',
      'event_id',
      'exception',
      'fingerprint',
      'level',
      'platform',
      'release',
      'timestamp',
      'transaction',
    ]);
    expect(event).toMatchObject({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
      platform: 'node',
      level: 'error',
      release: '1.2.3',
      environment: 'test',
      transaction: 'GET /things/:id',
      exception: { values: [{ type: 'Error', value: 'ECONNRESET' }] },
    });
    expect(Date.parse(event.timestamp)).not.toBeNaN();
  });

  it('omits an empty stack trace', () => {
    expect(eventFor(TYPED).exception).toEqual({
      values: [{ type: 'string', value: '' }],
    });
  });

  it('groups by error, route and place, without the line', () => {
    const file = `${process.cwd()}/src/a.ts`;
    const at = (name: string, line: number) =>
      Object.assign(new Error('boom'), {
        stack: `Error: boom\n    at ${name} (${file}:${line}:1)\n    at node:internal/timers:1:1`,
      });
    const { fingerprint } = eventFor(at('first', 1));
    expect(fingerprint).toEqual([
      'Error',
      '',
      'GET /things/:id',
      'backend/src/a.ts:first',
    ]);
    expect(eventFor(at('first', 99)).fingerprint).toEqual(fingerprint);
    expect(eventFor(at('second', 1)).fingerprint).not.toEqual(fingerprint);
    expect(eventFor(at('first', 1), 'job x').fingerprint).not.toEqual(
      fingerprint,
    );
  });
});

describe('buildReportEvent', () => {
  it('names the report, its reason and the admin page only', () => {
    const event = buildReportEvent({
      id: 12,
      reason: 'phishing',
      adminUrl: 'https://app.example.org/admin',
      ...CONTEXT,
    });
    expect(event).toEqual({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
      timestamp: expect.any(String) as string,
      platform: 'node',
      level: 'warning',
      environment: 'test',
      release: '1.2.3',
      logentry: {
        formatted: 'Report #12: phishing - https://app.example.org/admin',
      },
      tags: { report: '12', reason: 'phishing' },
      fingerprint: ['report', '12'],
    });
  });
});

describe('transactionOf', () => {
  it.each([
    [{ path: '/_site/:username' }, 'GET /_site/:username'],
    [{ path: /secret/ }, 'GET (no route)'],
    [undefined, 'GET (no route)'],
  ])('gives the pattern of the route %j', (route, transaction) => {
    const request = { method: 'GET', url: `/${EMAIL}`, route };
    expect(transactionOf(request as unknown as Request)).toBe(transaction);
  });
});
