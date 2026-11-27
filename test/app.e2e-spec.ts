import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp, closeTestApp } from './support/create-test-app.js';

describe('Backend foundation (e2e)', () => {
  let app: NestExpressApplication | undefined;

  beforeAll(async () => {

    app = await createTestApp();
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  describe('GET /api/v1/health', () => {
    it('returns the success envelope with database status', async () => {
      const response = await request(app!.getHttpServer())
        .get('/api/v1/health')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { status: 'ok', database: 'up' },
      });
    });
  });

  describe('unknown routes', () => {
    it('returns a 404 error envelope', async () => {
      const response = await request(app!.getHttpServer())
        .get('/api/v1/does-not-exist')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 404,
        error: 'Not Found',
        path: '/api/v1/does-not-exist',
      });
      expect(response.body.message).toEqual(expect.any(String));
      expect(response.body.timestamp).toEqual(expect.any(String));
      expect(response.body.details).toBeUndefined();
    });
  });

  describe('validation', () => {
    it('returns 422 with field-level details for an invalid body', async () => {
      const response = await request(app!.getHttpServer())
        .post('/api/v1/test-validation')
        .send({ email: 'not-an-email', name: 'x', extra: true })
        .expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Validation failed',
        path: '/api/v1/test-validation',
      });
      expect(response.body.details).toEqual(
        expect.arrayContaining([
          {
            field: 'email',
            messages: expect.arrayContaining([
              expect.stringContaining('email'),
            ]),
          },
          {
            field: 'name',
            messages: expect.any(Array),
          },
          {
            field: 'extra',
            messages: expect.any(Array),
          },
        ]),
      );
    });
  });

  describe('throttling', () => {
    it('returns 429 after the route limit is exceeded', async () => {
      const route = '/api/v1/test-throttle';

      await request(app!.getHttpServer()).get(route).expect(200);
      await request(app!.getHttpServer()).get(route).expect(200);

      const response = await request(app!.getHttpServer())
        .get(route)
        .expect(429);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 429,
        error: 'Too Many Requests',
        path: route,
      });
      expect(response.body.message).toEqual(expect.any(String));
    });
  });

  describe('security headers', () => {
    it('sets helmet headers and hides the framework banner', async () => {
      const response = await request(app!.getHttpServer())
        .get('/api/v1/health')
        .expect(200);

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['content-security-policy']).toBeDefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });
});
