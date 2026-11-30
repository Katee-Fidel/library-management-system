import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { User } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';

// What req.user holds on a guarded route
export type AuthenticatedUser = Pick<User, 'id' | 'email' | 'name' | 'role'>;

// HS256 needs a key of at least 256 bits; a short one can be guessed from any token
const MIN_SECRET_LENGTH = 32;

// Stops the app at startup rather than letting it sign tokens with a missing or weak secret
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters. Set it in api/.env.`,
    );
  }
  return secret;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
      algorithms: ['HS256'],
    });
  }

  // The return value becomes req.user. The role is read from the database, not the
  // token, so a role change or a deleted account takes effect on the next request.
  async validate(payload: { sub?: unknown }): Promise<AuthenticatedUser> {
    // This API always sets a subject, so a signed token without one is not its own
    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      // GET /users/profile returns this as is, so never select the password hash
      select: { id: true, email: true, name: true, role: true },
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
