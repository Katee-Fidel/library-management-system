import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BorrowStatus, Prisma } from '@prisma/client';
import { isPrismaError } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { FindBorrowRequestsQueryDto } from './dto/find-borrow-requests-query.dto';
import { UpdateBorrowRequestDto } from './dto/update-borrow-request.dto';
import { calculateFine } from './fine-calculator';

// How long a loan lasts from approval, and what each late day costs
export const LOAN_PERIOD_DAYS = 14;
export const FINE_RATE_PER_DAY = 0.5;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// The statuses a request may move to from each status
const TRANSITIONS: Record<BorrowStatus, BorrowStatus[]> = {
  [BorrowStatus.PENDING]: [BorrowStatus.APPROVED, BorrowStatus.REJECTED],
  [BorrowStatus.APPROVED]: [BorrowStatus.RETURNED],
  [BorrowStatus.REJECTED]: [],
  [BorrowStatus.RETURNED]: [],
};

// Explicit selects, so no password hash or other user field can reach a response
const include = {
  book: { select: { id: true, title: true, author: true } },
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.BorrowRequestInclude;

// Prisma hands a Decimal back as an object that serialises to a string such as "2.5". A
// plain number is what a client expects of an amount, and a Decimal(10,2) is exact as one.
function present<T extends { fineAmount: Prisma.Decimal | null }>(request: T) {
  return { ...request, fineAmount: request.fineAmount?.toNumber() ?? null };
}

@Injectable()
export class BorrowRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, { bookId }: CreateBorrowRequestDto) {
    return this.prisma.$transaction(async (tx) => {
      // Holding the book's row serialises requests for it, so two simultaneous requests
      // from one patron cannot both pass the duplicate check below
      await this.lockBook(tx, bookId);

      const open = await tx.borrowRequest.findFirst({
        where: {
          userId,
          bookId,
          status: { in: [BorrowStatus.PENDING, BorrowStatus.APPROVED] },
        },
        select: { id: true },
      });
      if (open) {
        throw new ConflictException('You already have an open request for this book');
      }

      return present(await tx.borrowRequest.create({ data: { userId, bookId }, include }));
    });
  }

  async findAll({ status, page = 1, limit = 10 }: FindBorrowRequestsQueryDto) {
    const where: Prisma.BorrowRequestWhereInput = status ? { status } : {};

    const [data, total] = await this.prisma.$transaction([
      this.prisma.borrowRequest.findMany({
        where,
        include,
        // id breaks ties, so equal timestamps cannot repeat or vanish across pages
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.borrowRequest.count({ where }),
    ]);

    return {
      data: data.map(present),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async update(id: string, { status }: UpdateBorrowRequestDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.borrowRequest.findUnique({ where: { id } });
      if (!current) {
        throw new NotFoundException('Borrow request not found');
      }
      if (!TRANSITIONS[current.status].includes(status)) {
        throw new ConflictException(`A ${current.status} request cannot become ${status}`);
      }

      const now = new Date();
      let data: Prisma.BorrowRequestUpdateInput = { status };

      if (status === BorrowStatus.APPROVED) {
        // Count the loans out under the book's lock, so two approvals cannot both take
        // the last copy
        const totalCopies = await this.lockBook(tx, current.bookId);
        const onLoan = await tx.borrowRequest.count({
          where: { bookId: current.bookId, status: BorrowStatus.APPROVED },
        });
        if (onLoan >= totalCopies) {
          throw new ConflictException('No copies of this book are available');
        }
        data = { status, dueDate: new Date(now.getTime() + LOAN_PERIOD_DAYS * MS_PER_DAY) };
      }

      if (status === BorrowStatus.RETURNED) {
        if (!current.dueDate) {
          // Approval always sets one; a row without it was written by something else
          throw new Error(`Approved borrow request ${id} has no due date`);
        }
        const fineAmount = calculateFine(current.dueDate, now, FINE_RATE_PER_DAY);
        data = { status, returnedAt: now, fineAmount };
      }

      try {
        // Matching the status read above makes this a compare-and-swap: if another
        // librarian moved the request first, nothing matches
        return present(
          await tx.borrowRequest.update({ where: { id, status: current.status }, data, include }),
        );
      } catch (error) {
        if (isPrismaError(error, 'P2025')) {
          throw new ConflictException('This request was just changed. Reload and try again');
        }
        throw error;
      }
    });
  }

  // Takes a row lock on the book until the transaction ends and returns its copy count
  private async lockBook(tx: Prisma.TransactionClient, bookId: string): Promise<number> {
    const rows = await tx.$queryRaw<{ totalCopies: number }[]>`
      SELECT "totalCopies" FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
    if (rows.length === 0) {
      throw new NotFoundException('Book not found');
    }
    return rows[0].totalCopies;
  }
}
