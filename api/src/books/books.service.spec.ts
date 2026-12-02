import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BooksService } from './books.service';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' });

describe('BooksService', () => {
  const book = { findMany: jest.fn(), count: jest.fn(), update: jest.fn(), delete: jest.fn() };
  const $transaction = (operations: Promise<unknown>[]) => Promise.all(operations);
  const service = new BooksService({ book, $transaction } as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    book.findMany.mockResolvedValue([]);
    book.count.mockResolvedValue(0);
  });

  describe('findAll', () => {
    it('applies no filter and takes the first 10 by default', async () => {
      await service.findAll({});

      expect(book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {}, skip: 0, take: 10 }),
      );
    });

    it('builds the where clause from genreId and search, for both queries', async () => {
      await service.findAll({ genreId: 'g1', search: 'dune' });

      const where = {
        genreId: 'g1',
        OR: [
          { title: { contains: 'dune', mode: 'insensitive' } },
          { author: { contains: 'dune', mode: 'insensitive' } },
        ],
      };
      expect(book.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
      expect(book.count).toHaveBeenCalledWith({ where });
    });

    it.each([
      [undefined, [{ title: 'asc' }, { id: 'asc' }]],
      ['title' as const, [{ title: 'asc' }, { id: 'asc' }]],
      ['author' as const, [{ author: 'asc' }, { title: 'asc' }, { id: 'asc' }]],
    ])('orders by %s with a stable tie-break', async (sortBy, orderBy) => {
      await service.findAll({ sortBy });

      expect(book.findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy }));
    });

    it('escapes characters that LIKE treats specially', async () => {
      await service.findAll({ search: '50%_\\' });

      const { where } = book.findMany.mock.calls[0][0];
      expect(where.OR[0].title.contains).toBe('50\\%\\_\\\\');
    });

    it('skips earlier pages and reports the totals', async () => {
      book.count.mockResolvedValue(12);

      const result = await service.findAll({ page: 3, limit: 5 });

      expect(book.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 10, take: 5 }));
      expect(result.meta).toEqual({ page: 3, limit: 5, total: 12, totalPages: 3 });
    });
  });

  describe('database errors', () => {
    it.each([
      ['P2002', ConflictException],
      ['P2003', BadRequestException],
      ['P2025', NotFoundException],
    ])('turns %s into %p', async (code, expected) => {
      book.update.mockRejectedValue(prismaError(code));

      await expect(service.update('b1', {})).rejects.toThrow(expected);
    });

    it('reads P2003 on delete as a book that has borrow requests, not a missing genre', async () => {
      book.delete.mockRejectedValue(prismaError('P2003'));

      await expect(service.remove('b1')).rejects.toThrow(
        new ConflictException('Book has borrow requests'),
      );
    });

    it('passes anything else through unchanged', async () => {
      const failure = new Error('connection lost');
      book.update.mockRejectedValue(failure);

      await expect(service.update('b1', {})).rejects.toBe(failure);
    });
  });
});
