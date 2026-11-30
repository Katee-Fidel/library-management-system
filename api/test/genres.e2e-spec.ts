import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

describe('genres', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  const http = () => request(app.getHttpServer());
  const post = (body: object) => http().post('/genres').auth(token, { type: 'bearer' }).send(body);
  const patch = (id: string, body: object) =>
    http().patch(`/genres/${id}`).auth(token, { type: 'bearer' }).send(body);
  const remove = (id: string) => http().delete(`/genres/${id}`).auth(token, { type: 'bearer' });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    ({ token } = await createUser(app, Role.LIBRARIAN));
  });

  afterAll(() => app.close());

  it('creates, reads, updates and deletes a genre', async () => {
    const created = await post({ name: '  Poetry  ', id: 'chosen-by-client' }).expect(201);
    const { id } = created.body;
    expect(created.body).toEqual({ id: expect.any(String), name: 'Poetry' });
    expect(id).not.toBe('chosen-by-client');

    await http().get(`/genres/${id}`).expect(200, { id, name: 'Poetry' });
    await patch(id, { name: 'Verse' }).expect(200, { id, name: 'Verse' });
    await remove(id).expect(204);
    await http().get(`/genres/${id}`).expect(404);
  });

  it('lists genres by name without a token', async () => {
    await post({ name: 'Western' }).expect(201);
    await post({ name: 'Biography' }).expect(201);

    const res = await http().get('/genres').expect(200);
    expect(res.body.map((genre: { name: string }) => genre.name)).toEqual(['Biography', 'Western']);
  });

  it('rejects a name already in use', async () => {
    await post({ name: 'Drama' }).expect(201);
    const other = await post({ name: 'Satire' }).expect(201);

    await post({ name: 'Drama' }).expect(409);
    await patch(other.body.id, { name: 'Drama' }).expect(409);
  });

  it.each([{}, { name: '   ' }, { name: 5 }, { name: null }, { name: 'x'.repeat(101) }])(
    'rejects the body %j',
    async (body) => {
      await post(body).expect(400);
    },
  );

  it('rejects an explicit null on update', async () => {
    const genre = await post({ name: 'Essays' }).expect(201);
    await patch(genre.body.id, { name: null }).expect(400);
  });

  it('returns 404 for an unknown genre', async () => {
    await http().get('/genres/unknown').expect(404);
    await patch('unknown', { name: 'Anything' }).expect(404);
    await remove('unknown').expect(404);
  });

  it('refuses to delete a genre that still has books', async () => {
    const genre = await prisma.genre.create({
      data: { name: 'In use', books: { create: { title: 'Kept', author: 'Someone' } } },
    });

    await remove(genre.id).expect(409);
    await http().get(`/genres/${genre.id}`).expect(200);
  });
});
