import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openSecurityApp, type SecurityApp } from './support/security-app.js';

const NGINX = new URL('../../../frontend/nginx.conf', import.meta.url);

describe('limits of the API', () => {
  let security: SecurityApp;

  beforeAll(async () => {
    security = await openSecurityApp();
  });

  afterAll(() => security.close());

  it('limits the listing of the folders of a repository on its own', async () => {
    const { cookie } = await security.createSite();
    const address = security.nextIp();
    const from = (url: string) =>
      security.api('get', url, { cookie }).set('X-Forwarded-For', address);
    let status = 0;
    for (let attempt = 0; attempt < 100 && status !== 429; attempt += 1) {
      ({ status } = await from('/api/portfolio/projects/github/1/folders'));
    }
    expect(status).toBe(429);
    await from('/api/auth/me').expect(200);
  });

  it('forwards the visitor address through the dashboard proxy without adding to it', async () => {
    const configuration = await readFile(NGINX, 'utf8');
    expect(configuration).toContain('proxy_pass $backend;');
    expect(configuration).not.toMatch(
      /proxy_set_header\s+X-Forwarded-For|real_ip/i,
    );
  });
});
