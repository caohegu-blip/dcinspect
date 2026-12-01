import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from '../../database/database';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('issues a role-bearing JWT for a seeded local user', async () => {
    const database = createLocalDatabase(':memory:');
    const jwt = new JwtService({ secret: 'test-secret' });
    const service = new AuthService(database.db, jwt);
    const user = {
      id: randomUUID(),
      username: 'admin',
      password: 'LocalPass123!',
      name: '本地管理员',
      employeeId: 'LOCAL-ADMIN',
      role: 'admin' as const,
    };

    await service.createUser(user);
    const result = await service.login(user.username, user.password);

    expect(result.user).toMatchObject({
      id: user.id,
      username: user.username,
      role: 'admin',
    });
    expect(await jwt.verifyAsync(result.accessToken)).toMatchObject({
      sub: user.id,
      role: 'admin',
    });

    database.close();
  });

  it('creates the default administrator on an empty local database', async () => {
    const database = createLocalDatabase(':memory:');
    const service = new AuthService(database.db, new JwtService({ secret: 'test-secret' }));

    await service.ensureDefaultAccounts();

    await expect(service.login('admin', 'Admin123!')).resolves.toMatchObject({
      user: { role: 'admin' },
    });
    database.close();
  });
});
