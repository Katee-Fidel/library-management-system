import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

describe('GET /users/profile', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const profile = (token: string) => http().get('/users/profile').auth(token, { type: 'bearer' });

  beforeAll(async () => {
    app = await createApp();
    await resetDatabase(app.get(PrismaService));
  });

  afterAll(() => app.close());

  it('accepts the token from registration and returns that user, without the hash', async () => {
    const account = { email: 'me@example.com', name: 'Me', password: 'correct-horse-battery' };
    const registered = await http().post('/auth/register').send(account).expect(201);

    const res = await profile(registered.body.accessToken).expect(200);

    expect(res.body).toEqual({
      id: registered.body.id,
      email: account.email,
      name: account.name,
      role: 'PATRON',
    });
  });

  it('returns whoever the token belongs to', async () => {
    const { user, token } = await createUser(app, Role.LIBRARIAN);

    const res = await profile(token).expect(200);

    expect(res.body).toMatchObject({ id: user.id, role: 'LIBRARIAN' });
  });

  it('needs a valid token for an existing user', async () => {
    const orphaned = await app.get(JwtService).signAsync({ sub: 'no-such-user' });

    await http().get('/users/profile').expect(401);
    await profile('not.a.token').expect(401);
    await profile(orphaned).expect(401);
  });
});
