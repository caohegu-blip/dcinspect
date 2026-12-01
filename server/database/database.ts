import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';

export const LOCAL_DATABASE = Symbol('LOCAL_DATABASE');
export type LocalDatabase = BetterSQLite3Database<typeof schema>;

export interface LocalDatabaseHandle {
  db: LocalDatabase;
  close(): void;
}

const CREATE_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    name TEXT NOT NULL, employee_id TEXT NOT NULL UNIQUE, role TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, address TEXT, lat TEXT, lng TEXT,
    owner_id TEXT, owner_name TEXT, enabled INTEGER NOT NULL DEFAULT 1,
    _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE TABLE IF NOT EXISTS check_items (
    id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL,
    standard TEXT, method TEXT, result_type TEXT NOT NULL DEFAULT 'normal_abnormal', unit TEXT,
    min_value TEXT, max_value TEXT, required INTEGER NOT NULL DEFAULT 1,
    photo_mode TEXT NOT NULL DEFAULT 'none', photo_count INTEGER NOT NULL DEFAULT 1,
    exception_level TEXT NOT NULL DEFAULT 'normal', sort INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT,
    _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE TABLE IF NOT EXISTS check_templates (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, item_ids TEXT NOT NULL DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT,
    _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE TABLE IF NOT EXISTS check_plans (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, template_id TEXT NOT NULL, executor_id TEXT NOT NULL,
    executor_name TEXT NOT NULL, deadline_hours INTEGER NOT NULL DEFAULT 2,
    enabled INTEGER NOT NULL DEFAULT 1, room_ids TEXT NOT NULL DEFAULT '[]', cron_expression TEXT NOT NULL,
    _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE TABLE IF NOT EXISTS check_tasks (
    id TEXT PRIMARY KEY, task_no TEXT NOT NULL, plan_id TEXT, plan_name TEXT, room_id TEXT, room_name TEXT,
    frequency TEXT, period_key TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT,
    planned_date TEXT NOT NULL, deadline TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
    items TEXT NOT NULL DEFAULT '[]', submitted_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT,
    _updated_at TEXT NOT NULL, _updated_by TEXT, UNIQUE(plan_id, period_key)
  );
  CREATE INDEX IF NOT EXISTS idx_check_tasks_executor_date ON check_tasks(executor_id, planned_date);
  CREATE TABLE IF NOT EXISTS exception_orders (
    id TEXT PRIMARY KEY, order_no TEXT NOT NULL, task_id TEXT, task_no TEXT, room_name TEXT, item_name TEXT,
    level TEXT NOT NULL, description TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]', reporter_id TEXT NOT NULL,
    reporter_name TEXT NOT NULL, handler_id TEXT, handler_name TEXT, handle_note TEXT,
    handle_photos TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', acceptor_id TEXT,
    acceptor_name TEXT, accept_note TEXT, closed_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT,
    _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_exception_orders_status ON exception_orders(status);
  CREATE TABLE IF NOT EXISTS inspection_records (
    id TEXT PRIMARY KEY, room_name TEXT NOT NULL, inspector_id TEXT NOT NULL, inspector_name TEXT NOT NULL,
    status TEXT NOT NULL, remark TEXT, items TEXT NOT NULL DEFAULT '[]', _created_at TEXT NOT NULL,
    _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_inspection_records_created_at ON inspection_records(_created_at);
`;

export function createLocalDatabase(path: string): LocalDatabaseHandle {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('journal_mode = WAL');
  sqlite.exec(CREATE_SCHEMA_SQL);
  return {
    db: drizzle(sqlite, { schema }),
    close: () => sqlite.close(),
  };
}

export function defaultDatabasePath(): string {
  const root = process.env.DCINSPECT_DATA_DIR
    ?? join(process.env.LOCALAPPDATA ?? process.cwd(), 'dcinspect');
  return join(root, 'dcinspect.sqlite');
}
