import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { testDatabaseUrl } from './database-url';

// The rate limit is off unless a test asks for it, so other tests can log in freely
export async function createApp({ rateLimit = false } = {}): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (!rateLimit) {
    builder.overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true });
  }
  const app = (await builder.compile()).createNestApplication();
  // Mirrors main.ts
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.enableCors();
  await app.init();
  return app;
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  testDatabaseUrl(); // throws unless this is a disposable database
  await prisma.$transaction([
    prisma.booking.deleteMany(),
    prisma.space.deleteMany(),
    prisma.borrowRequest.deleteMany(),
    prisma.review.deleteMany(),
    prisma.book.deleteMany(),
    prisma.genre.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function createUser(app: INestApplication, role: Role) {
  const user = await app.get(PrismaService).user.create({
    data: { email: `${randomUUID()}@example.com`, name: role, role },
  });
  const token = await app.get(JwtService).signAsync({ sub: user.id });
  return { user, token };
}
