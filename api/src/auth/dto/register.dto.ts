import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { CleanText } from '../../common/clean-text.decorator';
import { FitsBcrypt, NormalizeEmail } from './password-email';

// No role field: whitelist strips it, so nobody can register as a librarian
export class RegisterDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @CleanText()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(8)
  @FitsBcrypt()
  password!: string;
}
