import { INestApplication } from '@nestjs/common';
import { BookingStatus, Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

const HOUR = 60 * 60 * 1000;
// A whole hour a week away, so no slot below ever falls in the past
const base = Math.ceil((Date.now() + 7 * 24 * HOUR) / HOUR) * HOUR;
const at = (hours: number) => new Date(base + hours * HOUR).toISOString();

describe('spaces and bookings', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let patron: Awaited<ReturnType<typeof createUser>>;
  let other: Awaited<ReturnType<typeof createUser>>;
  let librarian: Awaited<ReturnType<typeof createUser>>;
  let roomA: string;
  let roomB: string;
  const http = () => request(app.getHttpServer());
  const book = (body: object, token = patron.token) =>
    http().post('/bookings').auth(token, { type: 'bearer' }).send(body);
  const list = (query = '', token = librarian.token) =>
    http().get(`/bookings${query}`).auth(token, { type: 'bearer' });
  // Straight into the database, for bookings that could not be made through the API
  const seed = (data: { spaceId?: string; start: string; end: string; status?: BookingStatus }) =>
    prisma.booking.create({
      data: {
        spaceId: data.spaceId ?? roomA,
        userId: patron.user.id,
        startTime: data.start,
        endTime: data.end,
        status: data.status,
      },
    });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    patron = await createUser(app, Role.PATRON);
    other = await createUser(app, Role.PATRON);
    librarian = await createUser(app, Role.LIBRARIAN);
    roomA = (await prisma.space.create({ data: { name: 'Study Room A' } })).id;
    roomB = (await prisma.space.create({ data: { name: 'Computer Lab' } })).id;
  });

  beforeEach(() => prisma.booking.deleteMany());

  afterAll(() => app.close());

  describe('GET /spaces', () => {
    it('lists the spaces by name, without a token', async () => {
      const res = await http().get('/spaces').expect(200);

      expect(res.body).toEqual([
        { id: roomB, name: 'Computer Lab' },
        { id: roomA, name: 'Study Room A' },
      ]);
    });
  });

  describe('POST /bookings', () => {
    it('confirms a booking for the caller', async () => {
      const res = await book({ spaceId: roomA, startTime: at(0), endTime: at(2) }).expect(201);

      expect(res.body).toMatchObject({
        spaceId: roomA,
        userId: patron.user.id,
        status: BookingStatus.CONFIRMED,
        startTime: at(0),
        endTime: at(2),
        space: { id: roomA, name: 'Study Room A' },
      });
      expect(await prisma.booking.count()).toBe(1);
    });

    it('takes the booker and the status from the server, not the body', async () => {
      const res = await book({
        spaceId: roomA,
        startTime: at(0),
        endTime: at(1),
        userId: other.user.id,
        status: BookingStatus.CANCELLED,
      }).expect(201);

      expect(res.body).toMatchObject({
        userId: patron.user.id,
        status: BookingStatus.CONFIRMED,
      });
    });

    it('stores times given with an offset as the same instant', async () => {
      // The wall clock three hours ahead of UTC, written with its +03:00 offset
      const plusThree = (hours: number) =>
        at(hours + 3).replace('.000Z', '+03:00');

      const res = await book({
        spaceId: roomA,
        startTime: plusThree(0),
        endTime: plusThree(1),
      }).expect(201);

      expect(res.body).toMatchObject({ startTime: at(0), endTime: at(1) });
    });

    it.each(['spaceId', 'startTime', 'endTime'])('requires %s', async (field) => {
      const body = { spaceId: roomA, startTime: at(0), endTime: at(1), [field]: undefined };

      await book(body).expect(400);
    });

    it.each([
      ['a blank space id', { spaceId: '' }],
      ['a start time that is not text', { startTime: 1_900_000_000_000 }],
      ['a start time in words', { startTime: 'tomorrow at ten' }],
      ['a start time that is only a date', { startTime: '2030-01-15' }],
      ['a start time without a UTC offset', { startTime: '2030-01-15T10:00:00' }],
      ['a start time on a date that does not exist', { startTime: '2030-02-30T10:00:00Z' }],
      ['an end time without a UTC offset', { endTime: '2030-01-15T11:00:00' }],
      ['a null end time', { endTime: null }],
    ])('rejects %s', async (_label, change) => {
      await book({ spaceId: roomA, startTime: at(0), endTime: at(1), ...change }).expect(400);
    });

    it.each([
      ['ends before it starts', at(2), at(1)],
      ['ends as it starts', at(1), at(1)],
      ['starts in the past', new Date(Date.now() - 2 * HOUR).toISOString(), at(1)],
      ['lasts more than 8 hours', at(0), at(8.5)],
    ])('rejects a booking that %s', async (_label, startTime, endTime) => {
      await book({ spaceId: roomA, startTime, endTime }).expect(400);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('accepts a booking of exactly 8 hours', async () => {
      await book({ spaceId: roomA, startTime: at(0), endTime: at(8) }).expect(201);
    });

    it('returns 404 for an unknown space', async () => {
      await book({ spaceId: 'unknown', startTime: at(0), endTime: at(1) }).expect(404);
    });

    it('requires a token', async () => {
      const body = { spaceId: roomA, startTime: at(0), endTime: at(1) };

      await http().post('/bookings').send(body).expect(401);
      await book(body, 'not-a-token').expect(401);
    });

    describe('conflicts', () => {
      // An existing booking of 10:00 to 12:00, written as hours from the base time
      beforeEach(() => seed({ start: at(10), end: at(12) }));

      it.each([
        ['the same time', 10, 12],
        ['a time that starts inside it', 11, 13],
        ['a time that ends inside it', 9, 11],
        ['a time that holds it', 9, 13],
        ['a time inside it', 10.5, 11.5],
      ])('refuses %s', async (_label, start, end) => {
        const res = await book({ spaceId: roomA, startTime: at(start), endTime: at(end) });

        expect(res.status).toBe(409);
        expect(await prisma.booking.count()).toBe(1);
      });

      it.each([
        ['ends as it starts', 8, 10],
        ['starts as it ends', 12, 14],
        ['is well clear of it', 15, 16],
      ])('allows a booking that %s', async (_label, start, end) => {
        await book({ spaceId: roomA, startTime: at(start), endTime: at(end) }).expect(201);
      });

      it('allows the same time in another space', async () => {
        await book({ spaceId: roomB, startTime: at(10), endTime: at(12) }).expect(201);
      });

      it('refuses the same time for another patron', async () => {
        await book({ spaceId: roomA, startTime: at(10), endTime: at(12) }, other.token).expect(409);
      });

      it('allows a time held only by a cancelled booking', async () => {
        await prisma.booking.updateMany({ data: { status: BookingStatus.CANCELLED } });

        await book({ spaceId: roomA, startTime: at(10), endTime: at(12) }).expect(201);
      });
    });

    it('lets only one of many simultaneous bookings of a slot through', async () => {
      const attempts = 30;
      const results = await Promise.all(
        Array.from({ length: attempts }, (_, index) =>
          book(
            { spaceId: roomA, startTime: at(0), endTime: at(1) },
            index % 2 ? patron.token : other.token,
          ),
        ),
      );

      const statuses = results.map((res) => res.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(attempts - 1);
      expect(await prisma.booking.count()).toBe(1);
    });
  });

  describe('GET /bookings', () => {
    it('lists bookings with the latest start first, with the space and the booker', async () => {
      const early = await seed({ start: at(0), end: at(1) });
      const late = await seed({ spaceId: roomB, start: at(24), end: at(25) });

      const res = await list().expect(200);

      expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
      expect(res.body.data.map((item: { id: string }) => item.id)).toEqual([late.id, early.id]);
      expect(res.body.data[0]).toMatchObject({
        space: { id: roomB, name: 'Computer Lab' },
        user: { id: patron.user.id, email: patron.user.email },
      });
      expect(res.body.data[0].user).not.toHaveProperty('passwordHash');
    });

    it('filters by space', async () => {
      await seed({ start: at(0), end: at(1) });
      const inLab = await seed({ spaceId: roomB, start: at(0), end: at(1) });

      const res = await list(`?spaceId=${roomB}`).expect(200);

      expect(res.body.data.map((item: { id: string }) => item.id)).toEqual([inLab.id]);
      expect(res.body.meta.total).toBe(1);
    });

    it('pages with page and limit', async () => {
      for (const hour of [0, 2, 4]) {
        await seed({ start: at(hour), end: at(hour + 1) });
      }

      const second = await list('?limit=2&page=2').expect(200);

      expect(second.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect(second.body.data).toHaveLength(1);
    });

    it.each(['page=0', 'limit=101', 'limit=abc', 'spaceId=a&spaceId=b'])(
      'rejects ?%s',
      async (query) => {
        await list(`?${query}`).expect(400);
      },
    );

    it('requires a token, and a librarian', async () => {
      await http().get('/bookings').expect(401);
      await list('', patron.token).expect(403);
    });
  });
});
