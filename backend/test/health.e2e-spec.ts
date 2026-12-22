import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/create-test-app.js';

describe('health', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ origins: {} });
  });

  afterAll(() => app.close());

  it('answers without authentication', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Host', 'app.localhost:3000');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
