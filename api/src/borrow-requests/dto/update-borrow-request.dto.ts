import { BorrowStatus } from '@prisma/client';
import { IsIn } from 'class-validator';

// A request starts PENDING and never goes back, so PENDING is not a status to move to
export const TARGET_STATUSES = [
  BorrowStatus.APPROVED,
  BorrowStatus.REJECTED,
  BorrowStatus.RETURNED,
] as const;

export class UpdateBorrowRequestDto {
  @IsIn(TARGET_STATUSES)
  status!: (typeof TARGET_STATUSES)[number];
}
