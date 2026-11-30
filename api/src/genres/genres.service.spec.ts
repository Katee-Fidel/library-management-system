import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GenresService } from './genres.service';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' });

describe('GenresService', () => {
  const genre = { create: jest.fn(), update: jest.fn(), delete: jest.fn(), findUnique: jest.fn() };
  const service = new GenresService({ genre } as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  it('reports a duplicate name as a conflict', async () => {
    genre.create.mockRejectedValue(prismaError('P2002'));

    await expect(service.create({ name: 'Poetry' })).rejects.toThrow(ConflictException);
  });

  it('reports deleting a genre in use as a conflict', async () => {
    genre.delete.mockRejectedValue(prismaError('P2003'));

    await expect(service.remove('g1')).rejects.toThrow('Genre still has books');
  });

  it('reports a missing genre as not found', async () => {
    genre.findUnique.mockResolvedValue(null);
    genre.update.mockRejectedValue(prismaError('P2025'));

    await expect(service.findOne('g1')).rejects.toThrow(NotFoundException);
    await expect(service.update('g1', { name: 'Verse' })).rejects.toThrow(NotFoundException);
  });
});
