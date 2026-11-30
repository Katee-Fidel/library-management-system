import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CleanText } from '../../common/clean-text.decorator';

export class CreateGenreDto {
  @CleanText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
}
