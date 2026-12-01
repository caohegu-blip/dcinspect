import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from '../../database/database';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './auth.guard';

describe('LocalAuthGuard', () => {
  it('attaches the authenticated local user to the request', async () => {
    const database = createLocalDatabase(':memory:');
    const jwt = new JwtService({ secret: 'test-secret' });
    const auth = new AuthService(database.db, jwt);
    const user = {
      id: randomUUID(),
      username: 'inspector',
      password: 'LocalPass123!',
      name: '本地巡检员',
      employeeId: 'LOCAL-INSPECTOR',
      role: 'inspector' as const,
    };
    await auth.createUser(user);
    const login = await auth.login(user.username, user.password);
    const request: { headers: Record<string, string>; userContext?: unknown } = {
      headers: { authorization: `Bearer ${login.accessToken}` },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;

    await expect(new LocalAuthGuard(jwt, auth).canActivate(context)).resolves.toBe(true);
    expect(request.userContext).toMatchObject({ id: user.id, role: 'inspector' });

    database.close();
  });
});
