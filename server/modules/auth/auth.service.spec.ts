import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { createLocalDatabase } from '../../database/database';
import { checkItems, checkPlans, checkTasks, checkTemplates, rooms, seedRepairMarkers, users } from '../../database/schema';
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
    await service.ensurePatrolSeedData();
    await service.ensurePatrolSeedData();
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
    expect(sqlite.pragma('user_version', { simple: true })).toBe(4);
    sqlite.close();
    const reopened = createLocalDatabase(path);
    const reopenedService = new AuthService(reopened.db, new JwtService({ secret: 'test-secret' }));
    await reopenedService.ensurePatrolSeedData();
    expect(reopened.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).get()?.nameTh).toBe('ชื่อไทยที่กำหนดเอง');
    const task = { id: randomUUID(), taskNo: 'SEED-TASK', planId: 'seed-plan', periodKey: 'same', executorId: 'seed-user', plannedDate: '2026-12-01', deadline: '2026-12-01T09:00:00Z', items: [] };
    reopened.db.insert(checkTasks).values(task).run();
    expect(() => reopened.db.insert(checkTasks).values({ ...task, id: randomUUID() }).run()).toThrow();
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
  });

  it('preserves deliberately cleared Thai seed fields over a database restart', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'dcinspect-seed-clear-'));
    const path = join(directory, 'data.sqlite');
    let reopened: ReturnType<typeof createLocalDatabase> | undefined;
    try {
      const first = createLocalDatabase(path);
      await new AuthService(first.db, new JwtService({ secret: 'test-secret' })).ensurePatrolSeedData();
      // Simulate upgrading an older bilingual database whose seed marker did not yet exist.
      first.db.delete(seedRepairMarkers).run();
      const changedAt = '2026-12-02T00:00:00.000Z';
      first.db.update(checkItems).set({ standardTh: null, updatedAt: changedAt }).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).run();
      first.db.update(rooms).set({ addressTh: null, updatedAt: changedAt }).where(eq(rooms.id, '20000000-0000-4000-8000-000000000001')).run();
      first.db.update(checkTemplates).set({ descriptionTh: null, updatedAt: changedAt }).where(eq(checkTemplates.id, '30000000-0000-4000-8000-000000000001')).run();
      first.db.update(checkPlans).set({ nameTh: null, updatedAt: changedAt }).where(eq(checkPlans.id, '40000000-0000-4000-8000-000000000001')).run();
      first.close();

      reopened = createLocalDatabase(path);
      await new AuthService(reopened.db, new JwtService({ secret: 'test-secret' })).ensurePatrolSeedData();
      expect(reopened.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).get()?.standardTh).toBeNull();
      expect(reopened.db.select().from(rooms).where(eq(rooms.id, '20000000-0000-4000-8000-000000000001')).get()?.addressTh).toBeNull();
      expect(reopened.db.select().from(checkTemplates).where(eq(checkTemplates.id, '30000000-0000-4000-8000-000000000001')).get()?.descriptionTh).toBeNull();
      expect(reopened.db.select().from(checkPlans).where(eq(checkPlans.id, '40000000-0000-4000-8000-000000000001')).get()?.nameTh).toBeNull();
    } finally {
      reopened?.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('seeds Thai instructions with each item’s actual inspection criteria and method', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      await new AuthService(database.db, new JwtService({ secret: 'test-secret' })).ensurePatrolSeedData();
      const items = database.db.select().from(checkItems).all();
      expect(items).toHaveLength(20);
      expect(items.every((item) => item.standardTh && item.methodTh)).toBe(true);
      expect(new Set(items.map((item) => item.standardTh)).size).toBeGreaterThan(10);
      expect(new Set(items.map((item) => item.methodTh)).size).toBeGreaterThan(3);
      const temperature = items.find((item) => item.code === 'ENV-01');
      expect(temperature?.standardTh).toMatch(/18.*27.*40.*60/);
      expect(temperature?.methodTh).toMatch(/แสดง|เครื่อง|มาตร/);
    } finally {
      database.close();
    }
  });

  it('upgrades old generic Thai seed instructions without touching user-maintained translations', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      const service = new AuthService(database.db, new JwtService({ secret: 'test-secret' }));
      await service.ensurePatrolSeedData();
      database.db.delete(seedRepairMarkers).run();
      database.db.update(checkItems).set({ standardTh: 'ตรวจสอบตามมาตรฐานที่กำหนด', methodTh: 'ตรวจสอบหน้างาน' }).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).run();
      database.db.update(checkItems).set({ standardTh: 'มาตรฐานที่กำหนดเอง' }).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000002')).run();
      await service.ensurePatrolSeedData();
      const temperature = database.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000001')).get();
      const airCon = database.db.select().from(checkItems).where(eq(checkItems.id, '10000000-0000-4000-8000-000000000002')).get();
      expect(temperature?.standardTh).toMatch(/18.*27.*40.*60/);
      expect(temperature?.methodTh).not.toBe('ตรวจสอบหน้างาน');
      expect(airCon?.standardTh).toBe('มาตรฐานที่กำหนดเอง');
    } finally {
      database.close();
    }
  });

  it('serializes patrol seeding across concurrent startup processes', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'dcinspect-seed-concurrent-'));
    const path = join(directory, 'data.sqlite');
    createLocalDatabase(path).close();
    const goPath = join(directory, 'go');
    const workerIds = ['1', '2', '3', '4'];
    const children = workerIds.map((workerId) => {
      const child = spawn(process.execPath, [
        join(process.cwd(), 'node_modules', 'vitest', 'vitest.mjs'),
        'run',
        '--config',
        join(process.cwd(), 'vitest.config.ts'),
        'server/modules/auth/seed-concurrency-worker.spec.ts',
      ], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DCINSPECT_SEED_WORKER_DB: path,
          DCINSPECT_SEED_BARRIER_DIR: directory,
          DCINSPECT_SEED_WORKER_ID: workerId,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on('data', (chunk) => { output += chunk.toString(); });
      child.stderr.on('data', (chunk) => { output += chunk.toString(); });
      const result = new Promise<{ status: number | null; output: string }>((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (status) => resolve({ status, output }));
      });
      return { child, result };
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const deadline = Date.now() + 20_000;
        const check = () => {
          if (workerIds.every((workerId) => existsSync(join(directory, `ready-${workerId}`)))) {
            resolve();
          } else if (Date.now() >= deadline) {
            reject(new Error('Timed out waiting for concurrent seed workers.'));
          } else {
            setTimeout(check, 10);
          }
        };
        check();
      });
      writeFileSync(goPath, 'go');
      const results = await Promise.all(children.map(({ result }) => result));
      expect(results.map(({ status }) => status), results.map(({ output }) => output).join('\n')).toEqual([0, 0, 0, 0]);

      const database = createLocalDatabase(path);
      try {
        expect(database.db.select().from(checkItems).all()).toHaveLength(20);
        expect(database.db.select().from(rooms).all()).toHaveLength(1);
        expect(database.db.select().from(checkPlans).all()).toHaveLength(1);
        expect(database.db.select().from(seedRepairMarkers).all()).toEqual([{ id: 'bilingual-default-seeds-v2' }]);
      } finally {
        database.close();
      }
    } finally {
      if (!existsSync(goPath)) writeFileSync(goPath, 'go');
      for (const { child } of children) {
        if (child.exitCode === null) child.kill();
      }
      rmSync(directory, { recursive: true, force: true });
    }
  }, 30_000);

  it('rolls back all patrol seed rows and the marker when seeding fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'dcinspect-seed-rollback-'));
    const path = join(directory, 'data.sqlite');
    const database = createLocalDatabase(path);
    const sqlite = new Database(path);
    try {
      sqlite.exec(`
        CREATE TRIGGER fail_seed_template
        BEFORE INSERT ON check_templates
        BEGIN
          SELECT RAISE(ABORT, 'forced seed failure');
        END;
      `);
      const service = new AuthService(database.db, new JwtService({ secret: 'test-secret' }));

      await expect(service.ensurePatrolSeedData()).rejects.toThrow(/forced seed failure/i);
      expect(database.db.select().from(checkItems).all()).toEqual([]);
      expect(database.db.select().from(rooms).all()).toEqual([]);
      expect(database.db.select().from(seedRepairMarkers).all()).toEqual([]);

      sqlite.exec('DROP TRIGGER fail_seed_template');
      await service.ensurePatrolSeedData();
      expect(database.db.select().from(checkItems).all()).toHaveLength(20);
      expect(database.db.select().from(seedRepairMarkers).all()).toEqual([{ id: 'bilingual-default-seeds-v2' }]);
    } finally {
      sqlite.close();
      database.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('seeds patrol reference data without creating shared accounts', async () => {
    const database = createLocalDatabase(':memory:');
    const service = new AuthService(database.db, new JwtService({ secret: 'test-secret' }));

    await service.ensurePatrolSeedData();
    await service.ensurePatrolSeedData();

    expect(database.db.select().from(users).all()).toEqual([]);
    expect(database.db.select().from(checkItems).all()).toHaveLength(20);
    expect(database.db.select().from(checkPlans).where(eq(checkPlans.id, '40000000-0000-4000-8000-000000000001')).get()).toMatchObject({ enabled: false });
    database.close();
  });

});
