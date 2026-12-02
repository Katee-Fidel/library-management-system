import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { FindBookingsQueryDto } from './dto/find-bookings-query.dto';

// Without a cap, one booking could hold a space for years
export const MAX_BOOKING_HOURS = 8;

const MS_PER_HOUR = 60 * 60 * 1000;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateBookingDto) {
    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);

    if (endTime <= startTime) {
      throw new BadRequestException('endTime must be after startTime');
    }
    if (startTime.getTime() < Date.now()) {
      throw new BadRequestException('A booking cannot start in the past');
    }
    if (endTime.getTime() - startTime.getTime() > MAX_BOOKING_HOURS * MS_PER_HOUR) {
      throw new BadRequestException(`A booking can last at most ${MAX_BOOKING_HOURS} hours`);
    }

    return this.prisma.$transaction(async (tx) => {
      // Checking and then creating is a race on its own: two requests for the same slot
      // could both find it free. Holding the space's row makes them take turns, so the
      // second one sees the first one's booking.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Space" WHERE id = ${dto.spaceId} FOR UPDATE`;
      if (locked.length === 0) {
        throw new NotFoundException('Space not found');
      }

      // Two bookings overlap when each starts before the other ends, so one that ends
      // exactly as the next begins is fine. A cancelled booking holds nothing.
      const clash = await tx.booking.findFirst({
        where: {
          spaceId: dto.spaceId,
          status: { not: BookingStatus.CANCELLED },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
        select: { id: true },
      });
      if (clash) {
        throw new ConflictException('This space is already booked for part of that time');
      }

      return tx.booking.create({
        data: { spaceId: dto.spaceId, userId, startTime, endTime },
        include: { space: true },
      });
    });
  }

  async findAll({ spaceId, page = 1, limit = 10 }: FindBookingsQueryDto) {
    const where: Prisma.BookingWhereInput = spaceId ? { spaceId } : {};

    const [data, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: {
          space: true,
          // Explicit select, so no password hash or other user field can reach a response
          user: { select: { id: true, name: true, email: true } },
        },
        // Latest start first, so upcoming bookings lead; id breaks ties across pages
        orderBy: [{ startTime: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
