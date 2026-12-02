import { IsNotEmpty, IsString } from 'class-validator';

// Only the book. The requester comes from the token and the status starts as PENDING, so
// neither is declared here: whitelist strips anything a client sends for them.
export class CreateBorrowRequestDto {
  @IsString()
  @IsNotEmpty()
  bookId!: string;
}
