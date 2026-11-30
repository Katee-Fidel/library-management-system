import { Transform } from 'class-transformer';
import { IsInt, IsISBN, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { CleanText } from '../../common/clean-text.decorator';

export class CreateBookDto {
  @CleanText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @CleanText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  author!: string;

  // Stored without hyphens or spaces, so one ISBN cannot be saved twice in two formats
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase() : value,
  )
  @IsISBN()
  isbn!: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647) // the largest value a PostgreSQL INTEGER holds
  totalCopies!: number;

  @IsString()
  @IsNotEmpty()
  genreId!: string;
}
