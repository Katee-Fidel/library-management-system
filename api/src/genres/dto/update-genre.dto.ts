import { PartialType } from '@nestjs/mapped-types';
import { CreateGenreDto } from './create-genre.dto';

// Fields may be omitted, but an explicit null is still rejected
export class UpdateGenreDto extends PartialType(CreateGenreDto, { skipNullProperties: false }) {}
