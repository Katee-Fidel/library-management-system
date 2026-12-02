import { INestApplication } from '@nestjs/common';
import { BorrowStatus, Prisma, Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

const DAY = 24 * 60 * 60 * 1000;

describe('borrow requests', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let patron: Awaited<ReturnType<typeof createUser>>;
  let other: Awaited<ReturnType<typeof createUser>>;
  let librarian: Awaited<ReturnType<typeof createUser>>;
  let bookId: string;
  const http = () => request(app.getHttpServer());
  const post = (token: string, body: object) =>
    http().post('/borrow-requests').auth(token, { type: 'bearer' }).send(body);
  const patch = (id: string, body: object, token = librarian.token) =>
    http().patch(`/borrow-requests/${id}`).auth(token, { type: 'bearer' }).send(body);
  const list = (query = '', token = librarian.token) =>
    http().get(`/borrow-requests${query}`).auth(token, { type: 'bearer' });
  // Straight into the database, to set up states the API only reaches over time
  const seed = (data: Partial<Prisma.BorrowRequestUncheckedCreateInput> = {}) =>
    prisma.borrowRequest.create({ data: { userId: patron.user.id, bookId, ...data } });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    patron = await createUser(app, Role.PATRON);
    other = await createUser(app, Role.PATRON);
    librarian = await createUser(app, Role.LIBRARIAN);
    const genre = await prisma.genre.create({ data: { name: 'Poetry' } });
    ({ id: bookId } = await prisma.book.create({
      data: { title: 'Odes', author: 'John Keats', totalCopies: 1, genreId: genre.id },
    }));
  });

  beforeEach(async () => {
    await prisma.borrowRequest.deleteMany();
    await prisma.book.update({ where: { id: bookId }, data: { totalCopies: 1 } });
  });

  afterAll(() => app.close());

  describe('POST /borrow-requests', () => {
    it('creates a pending request for the caller', async () => {
      const res = await post(patron.token, { bookId }).expect(201);

      expect(res.body).toMatchObject({
        status: BorrowStatus.PENDING,
        userId: patron.user.id,
        bookId,
        dueDate: null,
        returnedAt: null,
        fineAmount: null,
        book: { id: bookId, title: 'Odes', author: 'John Keats' },
        user: { id: patron.user.id, email: patron.user.email },
      });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(await prisma.borrowRequest.count()).toBe(1);
    });

    it('lets a librarian ask to borrow too', async () => {
      await post(librarian.token, { bookId }).expect(201);
    });

    it('takes the requester and the outcome from the server, not the body', async () => {
      const res = await post(patron.token, {
        bookId,
        userId: other.user.id,
        status: BorrowStatus.RETURNED,
        fineAmount: 0,
        dueDate: '2000-01-01T00:00:00Z',
      }).expect(201);

      expect(res.body).toMatchObject({
        userId: patron.user.id,
        status: BorrowStatus.PENDING,
        fineAmount: null,
        dueDate: null,
      });
    });

    it.each([
      ['no body', {}],
      ['a blank book id', { bookId: '' }],
      ['a book id that is not text', { bookId: 5 }],
      ['a null book id', { bookId: null }],
    ])('rejects %s', async (_label, body) => {
      await post(patron.token, body).expect(400);
    });

    it('returns 404 for an unknown book', async () => {
      await post(patron.token, { bookId: 'unknown' }).expect(404);
    });

    it('requires a token', async () => {
      await http().post('/borrow-requests').send({ bookId }).expect(401);
      await post('not-a-token', { bookId }).expect(401);
    });

    it.each([BorrowStatus.PENDING, BorrowStatus.APPROVED])(
      'refuses a second request while one is %s',
      async (status) => {
        await seed({ status, dueDate: status === 'APPROVED' ? new Date() : null });

        await post(patron.token, { bookId }).expect(409);
        expect(await prisma.borrowRequest.count()).toBe(1);
      },
    );

    it.each([BorrowStatus.REJECTED, BorrowStatus.RETURNED])(
      'allows a new request once the last one is %s',
      async (status) => {
        await seed({ status });

        await post(patron.token, { bookId }).expect(201);
      },
    );

    it('lets two patrons ask for the same book', async () => {
      await post(patron.token, { bookId }).expect(201);
      await post(other.token, { bookId }).expect(201);
    });

    it('lets only one of many simultaneous requests from a patron through', async () => {
      const attempts = 30;
      const results = await Promise.all(
        Array.from({ length: attempts }, () => post(patron.token, { bookId })),
      );

      const statuses = results.map((res) => res.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(attempts - 1);
      expect(await prisma.borrowRequest.count()).toBe(1);
    });
  });

  describe('GET /borrow-requests', () => {
    it('lists requests newest first, with the book and the requester', async () => {
      const older = await seed({ requestedAt: new Date('2026-01-01T00:00:00Z') });
      const newer = await seed({ userId: other.user.id, requestedAt: new Date('2026-02-01') });

      const res = await list().expect(200);

      expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
      expect(res.body.data.map((item: { id: string }) => item.id)).toEqual([newer.id, older.id]);
      expect(res.body.data[0]).toMatchObject({
        book: { id: bookId, title: 'Odes', author: 'John Keats' },
        user: { id: other.user.id, email: other.user.email },
      });
      expect(res.body.data[0].user).not.toHaveProperty('passwordHash');
    });

    it('filters by status', async () => {
      await seed({ status: BorrowStatus.REJECTED });
      const pending = await seed();

      const res = await list('?status=PENDING').expect(200);

      expect(res.body.data.map((item: { id: string }) => item.id)).toEqual([pending.id]);
      expect(res.body.meta.total).toBe(1);
    });

    it('pages with page and limit', async () => {
      for (let day = 1; day <= 3; day++) {
        await seed({ requestedAt: new Date(`2026-01-0${day}T00:00:00Z`) });
      }

      const second = await list('?limit=2&page=2').expect(200);

      expect(second.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
      expect(second.body.data).toHaveLength(1);
    });

    it('returns a fine as a number', async () => {
      await seed({ status: BorrowStatus.RETURNED, fineAmount: 2.5 });

      const res = await list().expect(200);

      expect(res.body.data[0].fineAmount).toBe(2.5);
    });

    it.each(['status=LOST', 'status=pending', 'page=0', 'limit=101', 'limit=abc'])(
      'rejects ?%s',
      async (query) => {
        await list(`?${query}`).expect(400);
      },
    );

    it('requires a token, and a librarian', async () => {
      await http().get('/borrow-requests').expect(401);
      await list('', patron.token).expect(403);
    });
  });

  describe('PATCH /borrow-requests/:id', () => {
    it('approves a request, setting a due date two weeks out', async () => {
      const { id } = await seed();

      const res = await patch(id, { status: 'APPROVED' }).expect(200);

      const due = new Date(res.body.dueDate).getTime();
      expect(res.body.status).toBe(BorrowStatus.APPROVED);
      expect(Math.abs(due - (Date.now() + 14 * DAY))).toBeLessThan(60_000);
      expect(res.body).toMatchObject({ returnedAt: null, fineAmount: null });
      expect(res.body.book.id).toBe(bookId);
    });

    it('rejects a request, leaving no due date', async () => {
      const { id } = await seed();

      const res = await patch(id, { status: 'REJECTED' }).expect(200);

      expect(res.body).toMatchObject({ status: BorrowStatus.REJECTED, dueDate: null });
    });

    it('returns a book on time with no fine', async () => {
      const { id } = await seed({
        status: BorrowStatus.APPROVED,
        dueDate: new Date(Date.now() + 3 * DAY),
      });

      const res = await patch(id, { status: 'RETURNED' }).expect(200);

      expect(res.body).toMatchObject({ status: BorrowStatus.RETURNED, fineAmount: 0 });
      expect(new Date(res.body.returnedAt).getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('fines a late return for each day started past the due date', async () => {
      // 4.5 days late is the fifth day, at 0.50 a day
      const { id } = await seed({
        status: BorrowStatus.APPROVED,
        dueDate: new Date(Date.now() - 4.5 * DAY),
      });

      const res = await patch(id, { status: 'RETURNED' }).expect(200);

      expect(res.body).toMatchObject({ status: BorrowStatus.RETURNED, fineAmount: 2.5 });
      const saved = await prisma.borrowRequest.findUniqueOrThrow({ where: { id } });
      expect(saved.fineAmount?.toNumber()).toBe(2.5);
      expect(saved.returnedAt).not.toBeNull();
    });

    it('takes a book through request, approval and return', async () => {
      const { body } = await post(patron.token, { bookId }).expect(201);
      await patch(body.id, { status: 'APPROVED' }).expect(200);
      const res = await patch(body.id, { status: 'RETURNED' }).expect(200);

      expect(res.body).toMatchObject({ status: BorrowStatus.RETURNED, fineAmount: 0 });
    });

    it('refuses to approve when every copy is on loan', async () => {
      await seed({
        userId: other.user.id,
        status: BorrowStatus.APPROVED,
        dueDate: new Date(Date.now() + DAY),
      });
      const { id } = await seed();

      await patch(id, { status: 'APPROVED' }).expect(409);
      const saved = await prisma.borrowRequest.findUniqueOrThrow({ where: { id } });
      expect(saved).toMatchObject({ status: BorrowStatus.PENDING, dueDate: null });
    });

    it('refuses to approve a book with no copies', async () => {
      await prisma.book.update({ where: { id: bookId }, data: { totalCopies: 0 } });
      const { id } = await seed();

      await patch(id, { status: 'APPROVED' }).expect(409);
    });

    it('frees a copy when a book is returned', async () => {
      const onLoan = await seed({
        userId: other.user.id,
        status: BorrowStatus.APPROVED,
        dueDate: new Date(Date.now() + DAY),
      });
      const { id } = await seed();
      await patch(id, { status: 'APPROVED' }).expect(409);

      await patch(onLoan.id, { status: 'RETURNED' }).expect(200);

      await patch(id, { status: 'APPROVED' }).expect(200);
    });

    it('lets only one of many simultaneous approvals take the last copy', async () => {
      const patrons = await Promise.all(
        Array.from({ length: 20 }, () => createUser(app, Role.PATRON)),
      );
      const pending = await Promise.all(patrons.map(({ user }) => seed({ userId: user.id })));

      const results = await Promise.all(pending.map(({ id }) => patch(id, { status: 'APPROVED' })));

      const statuses = results.map((res) => res.status);
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(pending.length - 1);
      expect(await prisma.borrowRequest.count({ where: { status: 'APPROVED' } })).toBe(1);
    });

    it.each([
      [BorrowStatus.PENDING, 'RETURNED'],
      [BorrowStatus.APPROVED, 'APPROVED'],
      [BorrowStatus.APPROVED, 'REJECTED'],
      [BorrowStatus.REJECTED, 'APPROVED'],
      [BorrowStatus.REJECTED, 'RETURNED'],
      [BorrowStatus.RETURNED, 'APPROVED'],
      [BorrowStatus.RETURNED, 'RETURNED'],
    ])('refuses to move a %s request to %s', async (from, to) => {
      const { id } = await seed({
        status: from,
        dueDate: from === 'PENDING' || from === 'REJECTED' ? null : new Date(),
      });

      await patch(id, { status: to }).expect(409);
      const saved = await prisma.borrowRequest.findUniqueOrThrow({ where: { id } });
      expect(saved.status).toBe(from);
    });

    it.each([
      ['no status', {}],
      ['PENDING, which a request cannot go back to', { status: 'PENDING' }],
      ['an unknown status', { status: 'LOST' }],
      ['a status in lower case', { status: 'approved' }],
      ['a status that is not text', { status: 1 }],
      ['a null status', { status: null }],
    ])('rejects %s', async (_label, body) => {
      const { id } = await seed();

      await patch(id, body).expect(400);
    });

    it('ignores fields other than status', async () => {
      const { id } = await seed();

      const res = await patch(id, {
        status: 'REJECTED',
        fineAmount: 99,
        userId: other.user.id,
        dueDate: '2000-01-01T00:00:00Z',
      }).expect(200);

      expect(res.body).toMatchObject({
        userId: patron.user.id,
        fineAmount: null,
        dueDate: null,
      });
    });

    it('returns 404 for an unknown request', async () => {
      await patch('unknown', { status: 'APPROVED' }).expect(404);
    });

    it('requires a token, and a librarian, even for the request’s own patron', async () => {
      const { id } = await seed(); // the patron's own request

      await http().patch(`/borrow-requests/${id}`).send({ status: 'APPROVED' }).expect(401);
      await patch(id, { status: 'APPROVED' }, patron.token).expect(403);
      const saved = await prisma.borrowRequest.findUniqueOrThrow({ where: { id } });
      expect(saved.status).toBe(BorrowStatus.PENDING);
    });
  });
});
