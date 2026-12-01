import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createLocalDatabase } from '../../database/database';
import { checkItems, checkPlans, checkTemplates, rooms } from '../../database/schema';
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

  it('repairs an existing database seed idempotently without overwriting custom Thai values', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'dcinspect-seed-'));
    const path = join(directory, 'legacy.sqlite');
    const first = createLocalDatabase(path);
    first.db.insert(checkItems).values({ id: '10000000-0000-4000-8000-000000000001', code: 'ENV-01', name: '自定义中文项目', category: '自定义分类', standard: '自定义标准', method: '自定义方法', nameTh: 'ชื่อไทยที่กำหนดเอง', categoryTh: 'หมวดไทยที่กำหนดเอง', standardTh: 'มาตรฐานไทยที่กำหนดเอง', methodTh: 'วิธีไทยที่กำหนดเอง', resultType: 'normal_abnormal', required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1, enabled: true }).run();
    const service = new AuthService(first.db, new JwtService({ secret: 'test-secret' }));
    await service.ensureDefaultAccounts();
    await service.ensureDefaultAccounts();
    const custom = first.db.select().from(checkItems).where(eq(checkItems.code, 'ENV-01')).get();
    expect(custom).toMatchObject({ name: '自定义中文项目', nameTh: 'ชื่อไทยที่กำหนดเอง', categoryTh: 'หมวดไทยที่กำหนดเอง', standardTh: 'มาตรฐานไทยที่กำหนดเอง', methodTh: 'วิธีไทยที่กำหนดเอง' });
    expect(first.db.select().from(checkItems).all()).toHaveLength(20);
    expect(first.db.select().from(checkItems).all().every((item) => item.nameTh && item.categoryTh && item.standardTh && item.methodTh)).toBe(true);
    expect(first.db.select().from(rooms).get({ id: '20000000-0000-4000-8000-000000000001' })).toMatchObject({ nameTh: expect.any(String), addressTh: expect.any(String) });
    expect(first.db.select().from(checkTemplates).get({ id: '30000000-0000-4000-8000-000000000001' })).toMatchObject({ nameTh: expect.any(String), descriptionTh: expect.any(String) });
    expect(first.db.select().from(checkPlans).get({ id: '40000000-0000-4000-8000-000000000001' })).toMatchObject({ nameTh: expect.any(String), executorNameTh: expect.any(String) });
    first.close();
    const sqlite = new Database(path);
    expect(sqlite.pragma('user_version', { simple: true })).toBe(2);
    sqlite.close();
    const reopened = createLocalDatabase(path);
    const reopenedService = new AuthService(reopened.db, new JwtService({ secret: 'test-secret' }));
    await reopenedService.ensureDefaultAccounts();
    expect(reopened.db.select().from(checkItems).where(eq(checkItems.code, 'ENV-01')).get()?.nameTh).toBe('ชื่อไทยที่กำหนดเอง');
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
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
