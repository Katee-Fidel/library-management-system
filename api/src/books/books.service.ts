import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isPrismaError } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookDto } from './dto/create-book.dto';
import { FindBooksQueryDto } from './dto/find-books-query.dto';
import { UpdateBookDto } from './dto/update-book.dto';

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateBookDto) {
    try {
      return await this.prisma.book.create({ data: dto, include: { genre: true } });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  async findAll({ genreId, search, sortBy = 'title', page = 1, limit = 10 }: FindBooksQueryDto) {
    const where: Prisma.BookWhereInput = {};
    if (genreId) {
      where.genreId = genreId;
    }
    if (search) {
      // Prisma passes % and _ through as LIKE wildcards; escape them to match literally
      const term = search.replace(/[\\%_]/g, '\\$&');
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { author: { contains: term, mode: 'insensitive' } },
      ];
    }

    // id breaks ties, so equal values cannot repeat or vanish across pages
    const orderBy: Prisma.BookOrderByWithRelationInput[] =
      sortBy === 'author'
        ? [{ author: 'asc' }, { title: 'asc' }, { id: 'asc' }]
        : [{ title: 'asc' }, { id: 'asc' }];

    const [data, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        include: { genre: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.book.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const book = await this.prisma.book.findUnique({ where: { id }, include: { genre: true } });
    if (!book) {
      throw new NotFoundException('Book not found');
    }
    return book;
  }

  async update(id: string, dto: UpdateBookDto) {
    try {
      return await this.prisma.book.update({ where: { id }, data: dto, include: { genre: true } });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.book.delete({ where: { id } });
    } catch (error) {
      // Only a delete can hit this: BorrowRequest.bookId restricts removing a book that
      // has been requested, so its loans and fines are kept. toHttpError reads P2003 as
      // a missing genre, which is what create and update mean by it.
      if (isPrismaError(error, 'P2003')) {
        throw new ConflictException('Book has borrow requests');
      }
      throw this.toHttpError(error);
    }
  }

  private toHttpError(error: unknown) {
    if (isPrismaError(error, 'P2002')) {
      return new ConflictException('A book with this ISBN already exists');
    }
    if (isPrismaError(error, 'P2003')) {
      return new BadRequestException('Genre not found');
    }
    if (isPrismaError(error, 'P2025')) {
      return new NotFoundException('Book not found');
    }
    return error;
  }
}
