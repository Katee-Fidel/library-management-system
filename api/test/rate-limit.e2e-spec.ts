import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './utils';

describe('rate limit', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp({ rateLimit: true });
  });

  afterAll(() => app.close());

  // An empty body fails validation, so nothing is created, but the request still counts
  it.each(['/auth/login', '/auth/register'])(
    '%s allows 10 requests a minute, then returns 429',
    async (path) => {
      for (let attempt = 0; attempt < 10; attempt++) {
        await http().post(path).send({}).expect(400);
      }
      const res = await http().post(path).send({}).expect(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    },
  );

  it('does not limit catalog reads', async () => {
    for (let attempt = 0; attempt < 15; attempt++) {
      await http().get('/books').expect(200);
    }
  });
});
