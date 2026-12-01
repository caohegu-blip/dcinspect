import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createLocalDatabase } from '../../database/database';
import { checkItems, checkPlans, checkTasks, checkTemplates, rooms } from '../../database/schema';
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
    const legacy = new Database(path);
    legacy.pragma('user_version = 1');
    legacy.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL, employee_id TEXT NOT NULL UNIQUE, role TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _updated_at TEXT NOT NULL);
      CREATE TABLE rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, address TEXT, lat TEXT, lng TEXT, owner_id TEXT, owner_name TEXT, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_items (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, standard TEXT, method TEXT, result_type TEXT NOT NULL DEFAULT 'normal_abnormal', unit TEXT, min_value TEXT, max_value TEXT, required INTEGER NOT NULL DEFAULT 1, photo_mode TEXT NOT NULL DEFAULT 'none', photo_count INTEGER NOT NULL DEFAULT 1, exception_level TEXT NOT NULL DEFAULT 'normal', sort INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, item_ids TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, template_id TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT NOT NULL, deadline_hours INTEGER NOT NULL DEFAULT 2, enabled INTEGER NOT NULL DEFAULT 1, room_ids TEXT NOT NULL DEFAULT '[]', cron_expression TEXT NOT NULL, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_tasks (id TEXT PRIMARY KEY, task_no TEXT NOT NULL, plan_id TEXT, plan_name TEXT, room_id TEXT, room_name TEXT, frequency TEXT, period_key TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT, planned_date TEXT NOT NULL, deadline TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', items TEXT NOT NULL DEFAULT '[]', submitted_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT, UNIQUE(plan_id, period_key));
      CREATE TABLE exception_orders (id TEXT PRIMARY KEY, order_no TEXT NOT NULL, task_id TEXT, task_no TEXT, room_name TEXT, item_name TEXT, level TEXT NOT NULL, description TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]', reporter_id TEXT NOT NULL, reporter_name TEXT NOT NULL, handler_id TEXT, handler_name TEXT, handle_note TEXT, handle_photos TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', acceptor_id TEXT, acceptor_name TEXT, accept_note TEXT, closed_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE inspection_records (id TEXT PRIMARY KEY, room_name TEXT NOT NULL, inspector_id TEXT NOT NULL, inspector_name TEXT NOT NULL, status TEXT NOT NULL, remark TEXT, items TEXT NOT NULL DEFAULT '[]', _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
    `);
    legacy.prepare("INSERT INTO check_items (id, code, name, category, standard, method, _created_at, _updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run('10000000-0000-4000-8000-000000000001', 'CUSTOM-ENV-01', '自定义中文项目', '自定义分类', '自定义标准', '自定义方法', 'now', 'now');
    const randomItemId = randomUUID();
    legacy.prepare("INSERT INTO check_items (id, code, name, category, standard, method, _created_at, _updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(randomItemId, 'ENV-01', '随机自定义项目', '自定义分类', '自定义标准', '自定义方法', 'now', 'now');
    legacy.close();
    const first = createLocalDatabase(path);
    first.db.update(checkItems).set({ nameTh: 'ชื่อไทยที่กำหนดเอง', categoryTh: 'หมวดไทยที่กำหนดเอง', standardTh: 'มาตรฐานไทยที่กำหนดเอง', methodTh: 'วิธีไทยที่กำหนดเอง' }).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).run();
    const service = new AuthService(first.db, new JwtService({ secret: 'test-secret' }));
    await service.ensureDefaultAccounts();
    await service.ensureDefaultAccounts();
    const custom = first.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).get();
    const randomCustom = first.db.select().from(checkItems).where(eq(checkItems.id, randomItemId)).get();
    expect(custom).toMatchObject({ name: '自定义中文项目', nameTh: 'ชื่อไทยที่กำหนดเอง', categoryTh: 'หมวดไทยที่กำหนดเอง', standardTh: 'มาตรฐานไทยที่กำหนดเอง', methodTh: 'วิธีไทยที่กำหนดเอง' });
    expect(randomCustom).toMatchObject({ name: '随机自定义项目', nameTh: null, categoryTh: null, standardTh: null, methodTh: null });
    expect(first.db.select().from(checkItems).all()).toHaveLength(21);
    expect(first.db.select().from(checkItems).all().filter((item) => item.id.startsWith('10000000-0000-4000-8000-')).every((item) => item.nameTh && item.categoryTh && item.standardTh && item.methodTh)).toBe(true);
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
    expect(reopened.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).get()?.nameTh).toBe('ชื่อไทยที่กำหนดเอง');
    const task = { id: randomUUID(), taskNo: 'SEED-TASK', planId: 'seed-plan', periodKey: 'same', executorId: 'seed-user', plannedDate: '2026-12-01', deadline: '2026-12-01T09:00:00Z', items: [] };
    reopened.db.insert(checkTasks).values(task).run();
    expect(() => reopened.db.insert(checkTasks).values({ ...task, id: randomUUID() }).run()).toThrow();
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
