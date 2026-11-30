import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CleanText } from '../../common/clean-text.decorator';

export class FindBooksQueryDto {
  @IsOptional()
  @IsString()
  genreId?: string;

  // Matched against title and author, ignoring case
  @CleanText()
  @IsOptional()
  @IsString()
  search?: string;

  // Ascending; title when omitted
  @IsOptional()
  @IsIn(['title', 'author'])
  sortBy?: 'title' | 'author';

  // Query values arrive as strings
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
