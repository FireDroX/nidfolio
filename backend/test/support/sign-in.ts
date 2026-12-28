import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { Origins } from '../../src/origins/origins.interface.js';
import type { FakeGithub, FakeProfile } from './fake-github.js';

function cookiePair(response: request.Response, name: string): string {
  const headers = (response.headers['set-cookie'] ?? []) as unknown as string[];
  const header = headers.find((entry) =>
    entry.replace(/^__Host-/, '').startsWith(`${name}=`),
  );
  if (!header) {
    throw new Error(`No ${name} cookie in the ${response.status} response`);
  }
  return header.split(';')[0];
}

export async function signIn(
  app: NestExpressApplication,
  github: FakeGithub,
  account: FakeProfile,
  ip: string,
): Promise<string> {
  return (await openSession(app, github, account, ip)).access;
}

export async function openSession(
  app: NestExpressApplication,
  github: FakeGithub,
  account: FakeProfile,
  ip: string,
): Promise<{ access: string; refresh: string }> {
  const get = (path: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('Host', app.get<Origins>('Origins').app.host)
      .set('X-Forwarded-For', ip);

  const started = await get('/api/auth/github');
  const { searchParams } = new URL(started.headers.location);
  const code = github.issueCode(account, searchParams.get('code_challenge')!);
  const finished = await get('/api/auth/github/callback')
    .set('Cookie', cookiePair(started, 'oauthState'))
    .query({ state: searchParams.get('state')!, code });
  return {
    access: cookiePair(finished, 'accessToken'),
    refresh: cookiePair(finished, 'refreshToken'),
  };
}
