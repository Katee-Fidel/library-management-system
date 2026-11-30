import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, resetDatabase } from './utils';

// Rules that live only in migration SQL, which the Prisma schema cannot express
describe('database rules', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
  });

  afterAll(() => app.close());

  it('has row-level security on every table', async () => {
    const unprotected = await prisma.$queryRaw`
      SELECT relname::text FROM pg_class
      WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace AND NOT relrowsecurity`;

    expect(unprotected).toEqual([]);
  });

  it('refuses a negative copy count', async () => {
    const genre = await prisma.genre.create({ data: { name: 'Checks' } });

    await expect(
      prisma.book.create({ data: { title: 'T', author: 'A', totalCopies: -1, genreId: genre.id } }),
    ).rejects.toThrow('Book_totalCopies_check');
  });

  it('refuses a rating outside 1 to 5', async () => {
    const genre = await prisma.genre.create({ data: { name: 'Ratings' } });
    const book = await prisma.book.create({ data: { title: 'T', author: 'A', genreId: genre.id } });
    const user = await prisma.user.create({ data: { email: 'r@example.com', name: 'R' } });

    await expect(
      prisma.review.create({ data: { bookId: book.id, userId: user.id, rating: 6 } }),
    ).rejects.toThrow('Review_rating_check');
  });
});
