import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

const account = { email: 'reader@example.com', name: 'Reader', password: 'correct-horse-battery' };

describe('auth', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
  });

  afterAll(() => app.close());

  describe('POST /auth/register', () => {
    it('creates a patron with a hashed password, ignoring any role sent', async () => {
      const res = await http()
        .post('/auth/register')
        .send({ ...account, email: ' Reader@Example.com ', role: 'LIBRARIAN' })
        .expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        email: account.email,
        name: account.name,
        role: 'PATRON',
        accessToken: expect.any(String),
      });
      const stored = await prisma.user.findUniqueOrThrow({ where: { email: account.email } });
      expect(stored.passwordHash).toMatch(/^\$2b\$12\$/);
      await expect(bcrypt.compare(account.password, stored.passwordHash!)).resolves.toBe(true);
    });

    it('rejects an email already in use, in any letter case', async () => {
      await http()
        .post('/auth/register')
        .send({ ...account, email: 'READER@example.com' })
        .expect(409);
    });

    it.each([
      ['an invalid email', { email: 'not-an-email' }],
      ['a malformed character in the email', { email: '\ud800@example.com' }],
      ['a short password', { password: 'short' }],
      ['a password over 72 bytes', { password: 'é'.repeat(37) }],
      ['a blank name', { name: '   ' }],
      ['a missing password', { password: undefined }],
    ])('rejects %s', async (_label, change) => {
      await http()
        .post('/auth/register')
        .send({ ...account, email: 'other@example.com', ...change })
        .expect(400);
    });
  });

  describe('POST /auth/login', () => {
    it('returns a token that identifies the user', async () => {
      const res = await http().post('/auth/login').send(account).expect(200);

      // 403 rather than 401: the token was accepted, and the user is a patron
      await http()
        .post('/genres')
        .auth(res.body.accessToken, { type: 'bearer' })
        .send({ name: 'Poetry' })
        .expect(403);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrong = await http()
        .post('/auth/login')
        .send({ email: account.email, password: 'wrong-password' })
        .expect(401);
      const unknown = await http()
        .post('/auth/login')
        .send({ email: 'nobody@example.com', password: account.password })
        .expect(401);
      expect(wrong.body).toEqual(unknown.body);
    });

    it('refuses a user who has no password', async () => {
      await prisma.user.create({ data: { email: 'old@example.com', name: 'Old' } });
      await http()
        .post('/auth/login')
        .send({ email: 'old@example.com', password: 'any-password' })
        .expect(401);
    });
  });

  describe('protected routes', () => {
    it.each([
      ['post', '/books'],
      ['patch', '/books/some-id'],
      ['delete', '/books/some-id'],
      ['post', '/genres'],
      ['patch', '/genres/some-id'],
      ['delete', '/genres/some-id'],
    ] as const)('%s %s needs a token, and a librarian', async (method, path) => {
      const { token } = await createUser(app, Role.PATRON);

      await http()[method](path).expect(401);
      await http()[method](path).auth(token, { type: 'bearer' }).expect(403);
    });

    it('rejects forged, expired, subjectless and orphaned tokens', async () => {
      const jwt = app.get(JwtService);
      const { user } = await createUser(app, Role.LIBRARIAN);
      const forger = new JwtService({ secret: 'a-different-secret-of-enough-length' });
      const tokens = {
        garbage: 'not.a.token',
        forged: await forger.signAsync({ sub: user.id }),
        expired: await jwt.signAsync({ sub: user.id }, { expiresIn: -10 }),
        subjectless: await jwt.signAsync({ role: 'LIBRARIAN' }),
        orphaned: await jwt.signAsync({ sub: 'no-such-user' }),
      };

      for (const [label, token] of Object.entries(tokens)) {
        const res = await http()
          .post('/genres')
          .auth(token, { type: 'bearer' })
          .send({ name: label });
        expect([label, res.status]).toEqual([label, 401]);
      }
    });

    it('applies a role change on the next request', async () => {
      const { user, token } = await createUser(app, Role.LIBRARIAN);
      const create = (name: string) =>
        http().post('/genres').auth(token, { type: 'bearer' }).send({ name });

      await create('Before').expect(201);
      await prisma.user.update({ where: { id: user.id }, data: { role: Role.PATRON } });
      await create('After').expect(403);
    });
  });
});
