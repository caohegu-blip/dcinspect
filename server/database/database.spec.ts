import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from './database';
import { checkPlans, checkTasks, rooms, users } from './schema';

describe('local SQLite database', () => {
  it('persists local users and enforces task period uniqueness', () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const planId = randomUUID();
    const roomId = randomUUID();

    database.db
      .insert(users)
      .values({
        id: randomUUID(),
        username: 'admin',
        passwordHash: 'hash',
        name: '管理员',
        employeeId: 'ADMIN001',
        role: 'admin',
        enabled: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const task = {
      id: randomUUID(),
      taskNo: 'T202611300700000001',
      planId,
      planName: '每日巡检',
      roomId,
      roomName: '一号机房',
      frequency: 'cron',
      periodKey: `20261130070000:${roomId}`,
      executorId: 'inspector',
      executorName: '巡检员',
      plannedDate: '2026-11-30',
      deadline: '2026-11-30T09:00:00.000Z',
      status: 'pending',
      items: [],
      createdAt: now,
      updatedAt: now,
    };

    database.db.insert(checkTasks).values(task).run();

    expect(() => database.db.insert(checkTasks).values({ ...task, id: randomUUID() }).run()).toThrow();
    database.db.insert(checkPlans).values({
      id: planId,
      name: '每日巡检',
      templateId: randomUUID(),
      executorId: 'inspector',
      executorName: '巡检员',
      deadlineHours: 2,
      enabled: true,
      roomIds: [roomId],
      cronExpression: '0 7 * * *',
      createdAt: now,
      updatedAt: now,
    }).run();

    expect(database.db.select().from(checkPlans).all()[0].roomIds).toEqual([roomId]);
    expect(database.db.select().from(users).all()).toHaveLength(1);

    database.close();
  });

  it('upgrades an old SQLite file without losing bilingual columns or uniqueness', () => {
    const directory = mkdtempSync(join(tmpdir(), 'dcinspect-migration-'));
    const path = join(directory, 'legacy.sqlite');
    const legacy = new Database(path);
    legacy.exec(`
      PRAGMA user_version = 1;
      CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL, employee_id TEXT NOT NULL UNIQUE, role TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _updated_at TEXT NOT NULL);
      CREATE TABLE rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, address TEXT, lat TEXT, lng TEXT, owner_id TEXT, owner_name TEXT, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_items (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, standard TEXT, method TEXT, result_type TEXT NOT NULL DEFAULT 'normal_abnormal', unit TEXT, min_value TEXT, max_value TEXT, required INTEGER NOT NULL DEFAULT 1, photo_mode TEXT NOT NULL DEFAULT 'none', photo_count INTEGER NOT NULL DEFAULT 1, exception_level TEXT NOT NULL DEFAULT 'normal', sort INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, item_ids TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, template_id TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT NOT NULL, deadline_hours INTEGER NOT NULL DEFAULT 2, enabled INTEGER NOT NULL DEFAULT 1, room_ids TEXT NOT NULL DEFAULT '[]', cron_expression TEXT NOT NULL, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE check_tasks (id TEXT PRIMARY KEY, task_no TEXT NOT NULL, plan_id TEXT, plan_name TEXT, room_id TEXT, room_name TEXT, frequency TEXT, period_key TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT, planned_date TEXT NOT NULL, deadline TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', items TEXT NOT NULL DEFAULT '[]', submitted_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT, UNIQUE(plan_id, period_key));
      CREATE TABLE exception_orders (id TEXT PRIMARY KEY, order_no TEXT NOT NULL, task_id TEXT, task_no TEXT, room_name TEXT, item_name TEXT, level TEXT NOT NULL, description TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]', reporter_id TEXT NOT NULL, reporter_name TEXT NOT NULL, handler_id TEXT, handler_name TEXT, handle_note TEXT, handle_photos TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', acceptor_id TEXT, acceptor_name TEXT, accept_note TEXT, closed_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      CREATE TABLE inspection_records (id TEXT PRIMARY KEY, room_name TEXT NOT NULL, inspector_id TEXT NOT NULL, inspector_name TEXT NOT NULL, status TEXT NOT NULL, remark TEXT, items TEXT NOT NULL DEFAULT '[]', _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
      INSERT INTO users VALUES ('u1', 'legacy', 'hash', '中文用户', 'E1', 'inspector', 1, 'now', 'now');
      INSERT INTO rooms VALUES ('r1', 'R1', '中文机房', '中文地址', NULL, NULL, NULL, '中文负责人', 1, 'now', NULL, 'now', NULL);
    `);
    legacy.close();

    const database = createLocalDatabase(path);
    const sqlite = new Database(path);
    const expectedColumns: Record<string, string[]> = {
      users: ['name_th'], rooms: ['name_th', 'address_th', 'owner_name_th'],
      check_items: ['name_th', 'category_th', 'standard_th', 'method_th'],
      check_templates: ['name_th', 'description_th'], check_plans: ['name_th', 'executor_name_th'],
      check_tasks: ['plan_name_th', 'room_name_th', 'executor_name_th'],
      exception_orders: ['room_name_th', 'item_name_th', 'reporter_name_th', 'handler_name_th', 'acceptor_name_th'],
    };
    for (const [table, columns] of Object.entries(expectedColumns)) {
      const actual = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      expect(actual.map((column) => column.name)).toEqual(expect.arrayContaining(columns));
    }
    expect(sqlite.pragma('user_version', { simple: true })).toBeGreaterThanOrEqual(2);
    expect(database.db.select().from(users).get()).toMatchObject({ name: '中文用户' });
    expect(database.db.select().from(rooms).get()).toMatchObject({ name: '中文机房', address: '中文地址' });
    sqlite.close(); database.close();

    const reopened = createLocalDatabase(path);
    expect(() => reopened.db.insert(checkTasks).values({ id: randomUUID(), taskNo: 'T1', planId: 'p1', periodKey: 'same', executorId: 'u1', plannedDate: '2026-12-01', deadline: '2026-12-01T09:00:00Z', items: [] }).run()).not.toThrow();
    expect(() => reopened.db.insert(checkTasks).values({ id: randomUUID(), taskNo: 'T2', planId: 'p1', periodKey: 'same', executorId: 'u1', plannedDate: '2026-12-01', deadline: '2026-12-01T09:00:00Z', items: [] }).run()).toThrow();
    reopened.close(); rmSync(directory, { recursive: true, force: true });
  });
});
