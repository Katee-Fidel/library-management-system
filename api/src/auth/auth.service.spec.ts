import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const create = jest.fn();
  const findUnique = jest.fn();
  const signAsync = jest.fn();
  const service = new AuthService(
    { user: { create, findUnique } } as unknown as PrismaService,
    { signAsync } as unknown as JwtService,
  );
  const password = 'correct-horse';
  const stored = { id: 'u1', passwordHash: bcrypt.hashSync(password, 4) };

  beforeEach(() => {
    jest.resetAllMocks();
    signAsync.mockResolvedValue('signed-token');
  });

  it('stores a bcrypt hash, never the password, and does not read it back', async () => {
    create.mockResolvedValue({ id: 'u1' });

    await service.register({ email: 'a@example.com', name: 'A', password });

    const { data, select } = create.mock.calls[0][0];
    expect(Object.keys(data).sort()).toEqual(['email', 'name', 'passwordHash']);
    await expect(bcrypt.compare(password, data.passwordHash)).resolves.toBe(true);
    expect(select).not.toHaveProperty('passwordHash');
  });

  it('returns the new user with a token for them', async () => {
    const user = { id: 'u1', email: 'a@example.com', name: 'A', role: 'PATRON' };
    create.mockResolvedValue(user);

    await expect(service.register({ email: user.email, name: user.name, password })).resolves.toEqual(
      { ...user, accessToken: 'signed-token' },
    );
    expect(signAsync).toHaveBeenCalledWith({ sub: 'u1' });
  });

  it('reports a duplicate email as a conflict', async () => {
    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(service.register({ email: 'a@example.com', name: 'A', password })).rejects.toThrow(
      ConflictException,
    );
  });

  it('signs a token carrying only the user id', async () => {
    findUnique.mockResolvedValue(stored);

    await expect(service.login({ email: 'a@example.com', password })).resolves.toEqual({
      accessToken: 'signed-token',
    });
    expect(signAsync).toHaveBeenCalledWith({ sub: 'u1' });
  });

  it.each([
    ['a wrong password', stored, 'wrong-password'],
    ['an unknown email', null, password],
    ['a user without a password', { id: 'u2', passwordHash: null }, password],
  ])('refuses %s', async (_label, user, attempt) => {
    findUnique.mockResolvedValue(user);

    await expect(service.login({ email: 'a@example.com', password: attempt })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(signAsync).not.toHaveBeenCalled();
  });
});
