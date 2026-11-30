import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Global so every feature module shares one PrismaClient and its connection pool
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
