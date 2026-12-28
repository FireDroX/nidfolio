import { execFile } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { request } from 'node:http';
import { connect, createServer } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';

const STOP_GRACE_SECONDS = 30;
const STOP_LIMIT_MS = 20_000;
const WAIT_LIMIT_MS = 10_000;

const docker = promisify(execFile).bind(null, 'docker');

function freePort() {
  return new Promise((resolve) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function accessToken(userId, version) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: userId,
    version: Number(version),
    type: 'access',
    iat: now,
    exp: now + 300,
  })}`;
  const signature = createHmac('sha256', process.env.JWT_ACCESS_SECRET)
    .update(unsigned)
    .digest('base64url');
  return `${unsigned}.${signature}`;
}

function accepts(port, host) {
  return new Promise((resolve) => {
    const probe = request(
      {
        host: '127.0.0.1',
        port,
        path: '/api/health',
        headers: { Host: host },
        agent: false,
        timeout: 1000,
      },
      (response) => {
        response.resume();
        resolve(true);
      },
    );
    probe.on('timeout', () => probe.destroy());
    probe.on('error', () => resolve(false));
    probe.end();
  });
}

async function until(condition, failure) {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  while (!(await condition())) {
    if (Date.now() > deadline) {
      throw new Error(failure);
    }
    await pause(100);
  }
}

async function gracefulStop(container, port, host, origin, userId, version) {
  const body = JSON.stringify({ category: 'Smoke', name: 'Graceful stop' });
  const half = Math.floor(body.length / 2);
  const socket = connect({ host: '127.0.0.1', port: Number(port) });
  let received = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => (received += chunk));
  socket.on('error', () => {});

  socket.write(
    [
      'POST /api/portfolio/skills HTTP/1.1',
      `Host: ${host}`,
      `Origin: ${origin}`,
      `Cookie: __Host-accessToken=${accessToken(userId, version)}`,
      'Content-Type: application/json',
      `Content-Length: ${body.length}`,
      'Expect: 100-continue',
      '',
      '',
    ].join('\r\n'),
  );
  await until(
    () => received.includes('100 Continue\r\n\r\n'),
    'the server never accepted the request',
  );
  socket.write(body.slice(0, half));

  const started = Date.now();
  const stopped = docker(['stop', '-t', String(STOP_GRACE_SECONDS), container]);
  await until(
    async () => !(await accepts(port, host)),
    'the container never began to stop',
  );
  if (socket.closed) {
    throw new Error('the request in progress was cut off by the stop');
  }
  socket.write(body.slice(half));

  await until(() => socket.closed, 'the connection was never closed');
  await stopped;
  const elapsed = Date.now() - started;

  const answer = received.split('100 Continue\r\n\r\n')[1] ?? '';
  const [head, payload = ''] = answer.split('\r\n\r\n');
  const status = /^HTTP\/1\.1 (\d{3})/.exec(head)?.[1];
  const length = /^content-length: (\d+)/im.exec(head)?.[1];
  if (status !== '201' || Number(length) !== Buffer.byteLength(payload)) {
    throw new Error(
      `incomplete or unexpected answer, status ${status ?? 'none'}`,
    );
  }
  const { stdout } = await docker([
    'inspect',
    '-f',
    '{{.State.ExitCode}}',
    container,
  ]);
  if (stdout.trim() !== '0') {
    throw new Error(`the container exited with code ${stdout.trim()}`);
  }
  if (elapsed > STOP_LIMIT_MS) {
    throw new Error(`the stop took ${elapsed} ms`);
  }
  console.log(
    `ok h  graceful stop: request in progress answered ${status}, exit code 0 after ${elapsed} ms`,
  );
}

const [command, ...args] = process.argv.slice(2);

if (command === 'free-port') {
  console.log(await freePort());
} else if (command === 'compare-images') {
  const { compareImages } =
    await import('../../backend/test/support/compare-images.ts');
  const { matches, differentShare, meanDifference } = await compareImages(
    ...args,
  );
  console.log(
    `${(differentShare * 100).toFixed(3)}% of the pixels differ, mean difference ${meanDifference.toFixed(3)}`,
  );
  process.exitCode = matches ? 0 : 1;
} else if (command === 'graceful-stop') {
  try {
    await gracefulStop(...args);
  } catch (error) {
    console.error(`FAIL h  graceful stop: ${error.message}`);
    process.exit(1);
  }
} else {
  console.error(
    'usage: smoke-helper.mjs free-port|compare-images|graceful-stop',
  );
  process.exit(2);
}
