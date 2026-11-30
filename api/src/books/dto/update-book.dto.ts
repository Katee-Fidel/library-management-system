import { PartialType } from '@nestjs/mapped-types';
import { CreateBookDto } from './create-book.dto';

// Fields may be omitted, but an explicit null is still rejected
export class UpdateBookDto extends PartialType(CreateBookDto, { skipNullProperties: false }) {}
