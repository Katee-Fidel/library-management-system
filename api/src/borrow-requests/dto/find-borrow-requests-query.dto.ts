import { BorrowStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination-query.dto';

export class FindBorrowRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(BorrowStatus)
  status?: BorrowStatus;
}
