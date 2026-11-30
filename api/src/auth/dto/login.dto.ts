import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { FitsBcrypt, NormalizeEmail } from './password-email';

export class LoginDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @FitsBcrypt()
  password!: string;
}
