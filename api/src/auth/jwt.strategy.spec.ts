import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getJwtSecret, JwtStrategy } from './jwt.strategy';

describe('getJwtSecret', () => {
  it.each([
    ['no', undefined],
    ['an empty', ''],
    ['a 31-character', 'x'.repeat(31)],
  ])('rejects %s secret', (_label, value) => {
    delete process.env.JWT_SECRET;
    if (value !== undefined) {
      process.env.JWT_SECRET = value;
    }

    expect(() => getJwtSecret()).toThrow('JWT_SECRET');
  });

  it('accepts a 32-character secret', () => {
    process.env.JWT_SECRET = 'x'.repeat(32);

    expect(getJwtSecret()).toBe('x'.repeat(32));
  });
});

describe('JwtStrategy.validate', () => {
  const findUnique = jest.fn();
  let strategy: JwtStrategy;

  beforeAll(() => {
    process.env.JWT_SECRET = 'x'.repeat(32);
    strategy = new JwtStrategy({ user: { findUnique } } as unknown as PrismaService);
  });

  beforeEach(() => findUnique.mockReset());

  it('rejects a token without a subject before querying', async () => {
    await expect(strategy.validate({})).rejects.toThrow(UnauthorizedException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects a user who no longer exists', async () => {
    findUnique.mockResolvedValue(null);

    await expect(strategy.validate({ sub: 'gone' })).rejects.toThrow(UnauthorizedException);
  });

  it('returns the user as the database has them', async () => {
    const user = { id: 'u1', email: 'a@example.com', role: 'PATRON' };
    findUnique.mockResolvedValue(user);

    await expect(strategy.validate({ sub: 'u1' })).resolves.toEqual(user);
  });
});
