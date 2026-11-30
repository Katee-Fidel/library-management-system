import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

class Routes {
  @Roles(Role.LIBRARIAN)
  restricted() {}

  open() {}
}

function contextFor(handler: () => void, user?: { role: Role }): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const { restricted, open } = Routes.prototype;

  it('allows a route that requires no role', () => {
    expect(guard.canActivate(contextFor(open))).toBe(true);
  });

  it('allows a user with the required role', () => {
    expect(guard.canActivate(contextFor(restricted, { role: Role.LIBRARIAN }))).toBe(true);
  });

  it('refuses a user with another role', () => {
    expect(guard.canActivate(contextFor(restricted, { role: Role.PATRON }))).toBe(false);
  });

  it('refuses a request with no user', () => {
    expect(guard.canActivate(contextFor(restricted))).toBe(false);
  });
});
