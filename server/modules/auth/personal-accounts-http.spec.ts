import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request, { type Test } from 'supertest';
import { eq } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { validationExceptionFactory } from '../../common/validation';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import { checkPlans, users } from '../../database/schema';
import { AuthService } from './auth.service';
import { validateBootstrapPassword } from './bootstrap-admin';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_PASSWORD = 'InitialAdmin#2026';
const LEGACY_SHARED_ADMIN_ID = '00000000-0000-4000-8000-000000000001';

describe('personal account HTTP API', () => {
  let app: INestApplication;
  let db: LocalDatabase;
  let dataDir: string;
  let adminToken: string;

  beforeEach(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'dcinspect-accounts-'));
    process.env.DCINSPECT_DATA_DIR = dataDir;
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, exceptionFactory: validationExceptionFactory }));
    await app.init();
    db = app.get(LOCAL_DATABASE);
    const auth = app.get(AuthService);
    await auth.createUser({
      id: ADMIN_ID,
      username: 'personal-admin',
      password: ADMIN_PASSWORD,
      name: '个人管理员',
      nameTh: 'ผู้ดูแลระบบส่วนบุคคล',
      employeeId: 'PA-001',
      role: 'admin',
    });
    adminToken = await login('personal-admin', ADMIN_PASSWORD);
  });

  afterEach(async () => {
    await app.close();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function withToken(test: Test, token = adminToken): Test {
    return test.set('Authorization', `Bearer ${token}`);
  }

  async function login(username: string, password: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ username, password });
    expect(response.status).toBe(201);
    return response.body.accessToken as string;
  }

  function createAccount(overrides: Record<string, unknown> = {}): Test {
    return withToken(request(app.getHttpServer()).post('/api/users')).send({
      username: `user-${randomUUID()}`,
      employeeId: `EMP-${randomUUID()}`,
      name: '个人巡检员',
      nameTh: 'ผู้ตรวจสอบส่วนบุคคล',
      role: 'inspector',
      ...overrides,
    });
  }

  it('creates an account with a one-time strong password and never exposes password data later', async () => {
    const created = await createAccount({ username: 'new-inspector', employeeId: 'EMP-100' });

    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({
      username: 'new-inspector',
      employeeId: 'EMP-100',
      name: '个人巡检员',
      nameTh: 'ผู้ตรวจสอบส่วนบุคคล',
      role: 'inspector',
      enabled: true,
      mustChangePassword: true,
    });
    expect(() => validateBootstrapPassword(created.body.initialPassword)).not.toThrow();
    expect(JSON.stringify(created.body)).not.toMatch(/passwordHash|password_hash/i);

    const signedIn = await request(app.getHttpServer()).post('/api/auth/login').send({
      username: 'new-inspector',
      password: created.body.initialPassword,
    });
    expect(signedIn.status).toBe(201);
    expect(signedIn.body.user.mustChangePassword).toBe(true);
    expect(signedIn.body.user).not.toHaveProperty('enabled');
    expect(signedIn.body.user).not.toHaveProperty('sessionVersion');

    const listed = await withToken(request(app.getHttpServer()).get('/api/users'));
    expect(listed.status).toBe(200);
    expect(listed.body.find((user: { username: string }) => user.username === 'new-inspector')).toEqual(created.body.user);
    expect(JSON.stringify(listed.body)).not.toMatch(/passwordHash|password_hash|sessionVersion/i);
  });

  it('enforces unique identifiers including disabled legacy rows with localized Thai errors', async () => {
    const existing = await createAccount({ username: 'unique-user', employeeId: 'UNIQUE-EMP' });
    db.insert(users).values({
      id: randomUUID(),
      username: 'disabled-legacy-name',
      employeeId: 'DISABLED-LEGACY-EMP',
      passwordHash: 'retained-legacy-hash',
      name: '停用旧账号',
      nameTh: 'บัญชีเดิมที่ปิดใช้งาน',
      role: 'inspector',
      enabled: false,
    }).run();

    const usernameConflict = await createAccount({ username: 'unique-user', employeeId: 'OTHER-EMP' }).set('Accept-Language', 'th');
    const employeeConflict = await createAccount({ username: 'other-user', employeeId: 'UNIQUE-EMP' }).set('Accept-Language', 'th');
    const legacyConflict = await createAccount({ username: 'disabled-legacy-name', employeeId: 'NEW-EMP' }).set('Accept-Language', 'th');
    const legacyUpdateConflict = await withToken(request(app.getHttpServer()).patch(`/api/users/${existing.body.user.id}`))
      .set('Accept-Language', 'th')
      .send({ employeeId: 'DISABLED-LEGACY-EMP' });

    expect(usernameConflict.status).toBe(409);
    expect(usernameConflict.body.error.message).toMatch(/[ก-๙]/u);
    expect(employeeConflict.status).toBe(409);
    expect(employeeConflict.body.error.message).toMatch(/[ก-๙]/u);
    expect(employeeConflict.body.error.message).not.toBe(usernameConflict.body.error.message);
    expect(legacyConflict.status).toBe(409);
    expect(legacyConflict.body.error.message).toBe(usernameConflict.body.error.message);
    expect(legacyUpdateConflict.status).toBe(409);
    expect(legacyUpdateConflict.body.error.message).toBe(employeeConflict.body.error.message);
  });

  it('requires both Chinese and Thai names for new personal accounts', async () => {
    const missingChinese = await createAccount({ name: '   ' }).set('Accept-Language', 'th');
    const missingThai = await createAccount({ nameTh: '   ' }).set('Accept-Language', 'th');

    expect(missingChinese.status).toBe(400);
    expect(missingChinese.body.error.message).toMatch(/[ก-๙]/u);
    expect(missingThai.status).toBe(400);
    expect(missingThai.body.error.message).toMatch(/[ก-๙]/u);
  });

  it('rejects account administration by inspectors', async () => {
    const created = await createAccount();
    const changed = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), await login(created.body.user.username, created.body.initialPassword))
      .send({ currentPassword: created.body.initialPassword, newPassword: 'ChangedInspector#2026' });
    const inspectorToken = changed.body.accessToken as string;

    const response = await withToken(request(app.getHttpServer()).get('/api/users'), inspectorToken).set('Accept-Language', 'th');

    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/[ก-๙]/u);
  });

  it('forces initial-password users to change their password and revokes the old JWT', async () => {
    const created = await createAccount({ username: 'forced-user', employeeId: 'FORCED-1' });
    const forcedToken = await login('forced-user', created.body.initialPassword);

    expect((await withToken(request(app.getHttpServer()).get('/api/auth/me'), forcedToken)).status).toBe(200);
    const blocked = await withToken(request(app.getHttpServer()).get('/api/auth/users'), forcedToken).set('Accept-Language', 'th');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.message).toMatch(/[ก-๙]/u);

    const weak = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), forcedToken)
      .set('Accept-Language', 'th')
      .send({ currentPassword: created.body.initialPassword, newPassword: 'weak' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.message).toMatch(/[ก-๙]/u);

    const wrongCurrent = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), forcedToken)
      .set('Accept-Language', 'th')
      .send({ currentPassword: 'WrongCurrent#2026', newPassword: 'ChangedPassword#2026' });
    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body.error.message).toMatch(/[ก-๙]/u);

    const changed = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), forcedToken)
      .send({ currentPassword: created.body.initialPassword, newPassword: 'ChangedPassword#2026' });
    expect(changed.status).toBe(201);
    expect(changed.body.user.mustChangePassword).toBe(false);
    expect((await withToken(request(app.getHttpServer()).get('/api/auth/me'), forcedToken)).status).toBe(401);
    expect((await withToken(request(app.getHttpServer()).get('/api/auth/users'), changed.body.accessToken)).status).toBe(200);
  });

  it('uses current database identity and revokes sessions after role changes', async () => {
    const created = await createAccount({ username: 'current-user', employeeId: 'CURRENT-1' });
    const forcedToken = await login('current-user', created.body.initialPassword);
    const changed = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), forcedToken)
      .send({ currentPassword: created.body.initialPassword, newPassword: 'CurrentUserPass#2026' });
    const currentToken = changed.body.accessToken as string;

    const renamed = await withToken(request(app.getHttpServer()).patch(`/api/users/${created.body.user.id}`))
      .send({ name: '数据库中的新姓名', nameTh: 'ชื่อใหม่ในฐานข้อมูล' });
    expect(renamed.status).toBe(200);
    const me = await withToken(request(app.getHttpServer()).get('/api/auth/me'), currentToken);
    expect(me.body).toMatchObject({ name: '数据库中的新姓名', nameTh: 'ชื่อใหม่ในฐานข้อมูล', role: 'inspector' });

    const promoted = await withToken(request(app.getHttpServer()).patch(`/api/users/${created.body.user.id}`)).send({ role: 'admin' });
    expect(promoted.status).toBe(200);
    expect((await withToken(request(app.getHttpServer()).get('/api/auth/me'), currentToken)).status).toBe(401);
  });

  it('resets passwords once, revokes sessions, and returns only the new temporary password', async () => {
    const created = await createAccount({ username: 'reset-user', employeeId: 'RESET-1' });
    const oldToken = await login('reset-user', created.body.initialPassword);
    const changed = await withToken(request(app.getHttpServer()).post('/api/auth/change-password'), oldToken)
      .send({ currentPassword: created.body.initialPassword, newPassword: 'BeforeResetPass#2026' });

    const reset = await withToken(request(app.getHttpServer()).post(`/api/users/${created.body.user.id}/reset-password`));
    expect(reset.status).toBe(201);
    expect(Object.keys(reset.body)).toEqual(['initialPassword']);
    expect(() => validateBootstrapPassword(reset.body.initialPassword)).not.toThrow();
    expect((await withToken(request(app.getHttpServer()).get('/api/auth/me'), changed.body.accessToken)).status).toBe(401);
    expect((await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'reset-user', password: 'BeforeResetPass#2026' })).status).toBe(401);
    const relogin = await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'reset-user', password: reset.body.initialPassword });
    expect(relogin.body.user.mustChangePassword).toBe(true);
  });

  it('disables login, revokes the JWT, hides disabled users from selectors, and pauses linked plans', async () => {
    const created = await createAccount({ username: 'disabled-user', employeeId: 'DISABLED-1' });
    const token = await login('disabled-user', created.body.initialPassword);
    const planId = randomUUID();
    db.insert(checkPlans).values({
      id: planId,
      name: '关联计划',
      templateId: 'template',
      executorId: created.body.user.id,
      executorName: created.body.user.name,
      deadlineHours: 2,
      enabled: true,
      roomIds: ['room'],
      cronExpression: '0 9 * * *',
    }).run();

    const disabled = await withToken(request(app.getHttpServer()).patch(`/api/users/${created.body.user.id}`)).send({ enabled: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.enabled).toBe(false);
    expect((await withToken(request(app.getHttpServer()).get('/api/auth/me'), token)).status).toBe(401);
    expect((await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'disabled-user', password: created.body.initialPassword })).status).toBe(401);
    const selectors = await withToken(request(app.getHttpServer()).get('/api/auth/users'));
    expect(selectors.body.some((user: { id: string }) => user.id === created.body.user.id)).toBe(false);
    expect(db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get()?.enabled).toBe(false);
  });

  it('never re-enables or resets a fixed legacy shared account', async () => {
    const legacyId = '00000000-0000-4000-8000-000000000002';
    db.insert(users).values({
      id: legacyId,
      username: 'legacy-shared-inspector',
      employeeId: 'LEGACY-SHARED-INSPECTOR',
      passwordHash: 'retained-legacy-hash',
      name: '旧共享巡检账号',
      nameTh: 'บัญชีผู้ตรวจสอบร่วมเดิม',
      role: 'inspector',
      enabled: false,
    }).run();

    const enabled = await withToken(request(app.getHttpServer()).patch(`/api/users/${legacyId}`))
      .set('Accept-Language', 'th')
      .send({ enabled: true });
    const reset = await withToken(request(app.getHttpServer()).post(`/api/users/${legacyId}/reset-password`))
      .set('Accept-Language', 'th');

    expect(enabled.status).toBe(409);
    expect(enabled.body.error.message).toMatch(/[ก-๙]/u);
    expect(reset.status).toBe(409);
    expect(db.select().from(users).where(eq(users.id, legacyId)).get()).toMatchObject({
      enabled: false,
      passwordHash: 'retained-legacy-hash',
    });
  });

  it('protects the final enabled personal administrator at the database boundary', async () => {
    db.insert(users).values({
      id: LEGACY_SHARED_ADMIN_ID,
      username: 'legacy-admin-record',
      passwordHash: 'not-a-real-hash',
      name: '旧共享账号',
      employeeId: 'LEGACY-ADMIN',
      role: 'admin',
      enabled: true,
    }).run();

    const downgrade = await withToken(request(app.getHttpServer()).patch(`/api/users/${ADMIN_ID}`))
      .set('Accept-Language', 'th')
      .send({ role: 'inspector' });
    const disable = await withToken(request(app.getHttpServer()).patch(`/api/users/${ADMIN_ID}`))
      .set('Accept-Language', 'th')
      .send({ enabled: false });

    expect(downgrade.status).toBe(409);
    expect(downgrade.body.error.message).toMatch(/[ก-๙]/u);
    expect(disable.status).toBe(409);
    expect(() => db.delete(users).where(eq(users.id, ADMIN_ID)).run()).toThrow(/LAST_PERSONAL_ADMIN/);
    expect(db.select().from(users).where(eq(users.id, ADMIN_ID)).get()).toMatchObject({ role: 'admin', enabled: true });
  });
});
