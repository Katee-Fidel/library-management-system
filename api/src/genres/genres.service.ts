import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { isPrismaError } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGenreDto } from './dto/create-genre.dto';
import { UpdateGenreDto } from './dto/update-genre.dto';

@Injectable()
export class GenresService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateGenreDto) {
    try {
      return await this.prisma.genre.create({ data: dto });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  findAll() {
    return this.prisma.genre.findMany({ orderBy: { name: 'asc' } });
  }

  async findOne(id: string) {
    const genre = await this.prisma.genre.findUnique({ where: { id } });
    if (!genre) {
      throw new NotFoundException('Genre not found');
    }
    return genre;
  }

  async update(id: string, dto: UpdateGenreDto) {
    try {
      return await this.prisma.genre.update({ where: { id }, data: dto });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.genre.delete({ where: { id } });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private toHttpError(error: unknown) {
    if (isPrismaError(error, 'P2002')) {
      return new ConflictException('A genre with this name already exists');
    }
    // Only a delete can hit this: Book.genreId restricts removing a genre in use
    if (isPrismaError(error, 'P2003')) {
      return new ConflictException('Genre still has books');
    }
    if (isPrismaError(error, 'P2025')) {
      return new NotFoundException('Genre not found');
    }
    return error;
  }
}
