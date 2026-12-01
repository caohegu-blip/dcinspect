import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ROLES_KEY } from './auth.decorators';
import { LocalRolesGuard } from './roles.guard';

const protectedHandler = (): void => undefined;

describe('LocalRolesGuard', () => {
  it('allows an administrator to invoke an admin-only route', () => {
    Reflect.defineMetadata(ROLES_KEY, ['admin'], protectedHandler);
    const request = { userContext: { role: 'admin' } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => protectedHandler,
      getClass: () => class ProtectedRoute {},
    } as unknown as ExecutionContext;

    expect(new LocalRolesGuard(new Reflector()).canActivate(context)).toBe(true);
  });
});
