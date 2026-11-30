import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { isPrismaError } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register({ email, name, password }: RegisterDto) {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    try {
      const user = await this.prisma.user.create({
        data: { email, name, passwordHash },
        // Never return the hash
        select: { id: true, email: true, name: true, role: true },
      });
      return { ...user, ...(await this.issueToken(user.id)) };
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login({ email, password }: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // One message for every failure, so it does not say which part was wrong
    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.issueToken(user.id);
  }

  private async issueToken(userId: string) {
    return { accessToken: await this.jwtService.signAsync({ sub: userId }) };
  }
}
