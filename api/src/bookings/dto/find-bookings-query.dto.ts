import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination-query.dto';

export class FindBookingsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  spaceId?: string;
}
