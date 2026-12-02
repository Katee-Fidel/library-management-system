import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, createUser, resetDatabase } from './utils';

const fields = ['title', 'author', 'isbn', 'totalCopies', 'genreId'];

describe('books', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let poetry: string;
  let fiction: string;
  const http = () => request(app.getHttpServer());
  const post = (body: object) => http().post('/books').auth(token, { type: 'bearer' }).send(body);
  const patch = (id: string, body: object) =>
    http().patch(`/books/${id}`).auth(token, { type: 'bearer' }).send(body);
  const valid = () => ({
    title: 'Odes',
    author: 'John Keats',
    isbn: '978-0-306-40615-7',
    totalCopies: 3,
    genreId: poetry,
  });
  // Borrow requests restrict deleting their book, so they go first
  const clearBooks = async () => {
    await prisma.borrowRequest.deleteMany();
    await prisma.book.deleteMany();
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    ({ token } = await createUser(app, Role.LIBRARIAN));
    poetry = (await prisma.genre.create({ data: { name: 'Poetry' } })).id;
    fiction = (await prisma.genre.create({ data: { name: 'Fiction' } })).id;
  });

  afterAll(() => app.close());

  describe('writes', () => {
    beforeEach(clearBooks);

    it('creates a book, storing the ISBN without separators', async () => {
      const res = await post(valid()).expect(201);

      expect(res.body).toMatchObject({ isbn: '9780306406157', totalCopies: 3 });
      expect(res.body.genre).toEqual({ id: poetry, name: 'Poetry' });
    });

    it('rejects the same ISBN written another way', async () => {
      await post(valid()).expect(201);
      await post({ ...valid(), isbn: '9780306406157' }).expect(409);
    });

    it.each(fields)('requires %s', async (field) => {
      await post({ ...valid(), [field]: undefined }).expect(400);
    });

    it.each([
      ['an ISBN with a wrong check digit', { isbn: '9780306406158' }],
      ['negative copies', { totalCopies: -1 }],
      ['fractional copies', { totalCopies: 1.5 }],
      ['copies sent as text', { totalCopies: '3' }],
      ['more copies than the column holds', { totalCopies: 3_000_000_000 }],
      ['a blank title', { title: '   ' }],
      ['an unknown genre', { genreId: 'unknown' }],
    ])('rejects %s', async (_label, change) => {
      await post({ ...valid(), ...change }).expect(400);
    });

    it('updates only the fields sent', async () => {
      const { body } = await post(valid()).expect(201);
      const res = await patch(body.id, { totalCopies: 7 }).expect(200);

      expect(res.body).toMatchObject({ id: body.id, title: 'Odes', totalCopies: 7 });
    });

    it.each(fields)('rejects a null %s on update', async (field) => {
      const { body } = await post(valid()).expect(201);
      await patch(body.id, { [field]: null }).expect(400);
    });

    it('deletes a book', async () => {
      const { body } = await post(valid()).expect(201);

      await http().delete(`/books/${body.id}`).auth(token, { type: 'bearer' }).expect(204);
      await http().get(`/books/${body.id}`).expect(404);
    });

    it('keeps a book that has borrow requests, so its loans and fines are not lost', async () => {
      const { body } = await post(valid()).expect(201);
      const { user } = await createUser(app, Role.PATRON);
      await prisma.borrowRequest.create({ data: { userId: user.id, bookId: body.id } });

      await http().delete(`/books/${body.id}`).auth(token, { type: 'bearer' }).expect(409);
      await http().get(`/books/${body.id}`).expect(200);
    });

    it('returns 404 for an unknown book', async () => {
      await http().get('/books/unknown').expect(404);
      await patch('unknown', { title: 'Anything' }).expect(404);
      await http().delete('/books/unknown').auth(token, { type: 'bearer' }).expect(404);
    });
  });

  describe('GET /books', () => {
    const titles = async (query: string) => {
      const res = await http().get(`/books?${query}`).expect(200);
      return res.body.data.map((book: { title: string }) => book.title);
    };

    beforeAll(async () => {
      await clearBooks();
      await prisma.book.createMany({
        data: [
          { title: '100% Proof', author: 'Ann', genreId: fiction },
          { title: 'Beloved', author: 'Toni Morrison', genreId: fiction },
          { title: 'Dune', author: 'Frank Herbert', genreId: fiction },
          { title: 'Odes', author: 'John Keats', genreId: poetry },
          { title: 'snake_case', author: 'Ben', genreId: poetry },
        ],
      });
    });

    it('returns page 1 of up to 10, ordered by title, without a token', async () => {
      const res = await http().get('/books').expect(200);

      expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 5, totalPages: 1 });
      expect(res.body.data).toHaveLength(5);
      expect(res.body.data[0].title).toBe('100% Proof');
    });

    it('pages with page and limit', async () => {
      expect(await titles('limit=2&page=1')).toEqual(['100% Proof', 'Beloved']);
      expect(await titles('limit=2&page=2')).toEqual(['Dune', 'Odes']);
      expect(await titles('limit=2&page=3')).toEqual(['snake_case']);
      expect(await titles('limit=2&page=4')).toEqual([]);
    });

    it('sorts by author or by title, across pages', async () => {
      expect(await titles('sortBy=author')).toEqual([
        '100% Proof', // Ann
        'snake_case', // Ben
        'Dune', // Frank Herbert
        'Odes', // John Keats
        'Beloved', // Toni Morrison
      ]);
      expect(await titles('sortBy=author&limit=2&page=2')).toEqual(['Dune', 'Odes']);
      expect(await titles('sortBy=title&limit=2')).toEqual(['100% Proof', 'Beloved']);
    });

    it('filters by genreId', async () => {
      expect(await titles(`genreId=${poetry}`)).toEqual(['Odes', 'snake_case']);
    });

    it('searches titles and authors, ignoring case', async () => {
      expect(await titles('search=dUnE')).toEqual(['Dune']);
      expect(await titles('search=morrison')).toEqual(['Beloved']);
    });

    it('treats % and _ as ordinary characters', async () => {
      expect(await titles('search=%25')).toEqual(['100% Proof']);
      expect(await titles('search=_')).toEqual(['snake_case']);
    });

    it('combines the filters with pagination', async () => {
      const res = await http().get(`/books?genreId=${fiction}&search=e&limit=1&page=2`).expect(200);

      expect(res.body.meta).toMatchObject({ total: 2, totalPages: 2 });
      expect(res.body.data.map((book: { title: string }) => book.title)).toEqual(['Dune']);
    });

    it.each([
      'page=0',
      'page=abc',
      'limit=0',
      'limit=101',
      'search=a&search=b',
      'sortBy=isbn',
      'sortBy=',
    ])('rejects ?%s', async (query) => {
      await http().get(`/books?${query}`).expect(400);
    });
  });
});
