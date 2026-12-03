import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';

export const LOCAL_DATABASE = Symbol('LOCAL_DATABASE');
export type LocalDatabase = BetterSQLite3Database<typeof schema>;
export interface LocalDatabaseHandle { db: LocalDatabase; close(): void }

const CURRENT_SCHEMA_VERSION = 7;
const CREATE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS seed_repair_markers (id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL, name_th TEXT, employee_id TEXT NOT NULL UNIQUE, role TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, must_change_password INTEGER NOT NULL DEFAULT 0, session_version INTEGER NOT NULL DEFAULT 0, _created_at TEXT NOT NULL, _updated_at TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS protect_last_personal_admin_update
BEFORE UPDATE OF role, enabled ON users
WHEN OLD.id NOT IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')
  AND OLD.role = 'admin' AND OLD.enabled = 1
  AND (NEW.role <> 'admin' OR NEW.enabled = 0)
  AND (SELECT COUNT(*) FROM users WHERE role = 'admin' AND enabled = 1 AND id NOT IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')) <= 1
BEGIN
  SELECT RAISE(ABORT, 'LAST_PERSONAL_ADMIN');
END;
CREATE TRIGGER IF NOT EXISTS protect_last_personal_admin_delete
BEFORE DELETE ON users
WHEN OLD.id NOT IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')
  AND OLD.role = 'admin' AND OLD.enabled = 1
  AND (SELECT COUNT(*) FROM users WHERE role = 'admin' AND enabled = 1 AND id NOT IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')) <= 1
BEGIN
  SELECT RAISE(ABORT, 'LAST_PERSONAL_ADMIN');
END;
CREATE TRIGGER IF NOT EXISTS protect_legacy_shared_account_update
BEFORE UPDATE OF enabled, password_hash ON users
WHEN OLD.id IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')
  AND (NEW.enabled <> 0 OR NEW.password_hash <> OLD.password_hash)
BEGIN
  SELECT RAISE(ABORT, 'LEGACY_SHARED_ACCOUNT_LOCKED');
END;
CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, name_th TEXT, address TEXT, address_th TEXT, lat TEXT, lng TEXT, owner_id TEXT, owner_name TEXT, owner_name_th TEXT, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE TABLE IF NOT EXISTS check_items (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, name_th TEXT, category TEXT NOT NULL, category_th TEXT, standard TEXT, standard_th TEXT, method TEXT, method_th TEXT, result_type TEXT NOT NULL DEFAULT 'normal_abnormal', unit TEXT, min_value TEXT, max_value TEXT, required INTEGER NOT NULL DEFAULT 1, photo_mode TEXT NOT NULL DEFAULT 'none', photo_count INTEGER NOT NULL DEFAULT 1, exception_level TEXT NOT NULL DEFAULT 'normal', sort INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE TABLE IF NOT EXISTS check_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_th TEXT, description TEXT, description_th TEXT, item_ids TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 1, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE TABLE IF NOT EXISTS check_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_th TEXT, template_id TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT NOT NULL, executor_name_th TEXT, deadline_hours INTEGER NOT NULL DEFAULT 2, enabled INTEGER NOT NULL DEFAULT 1, room_ids TEXT NOT NULL DEFAULT '[]', cron_expression TEXT NOT NULL, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE TABLE IF NOT EXISTS check_tasks (id TEXT PRIMARY KEY, task_no TEXT NOT NULL, plan_id TEXT, plan_name TEXT, plan_name_th TEXT, room_id TEXT, room_name TEXT, room_name_th TEXT, frequency TEXT, period_key TEXT NOT NULL, executor_id TEXT NOT NULL, executor_name TEXT, executor_name_th TEXT, planned_date TEXT NOT NULL, deadline TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', items TEXT NOT NULL DEFAULT '[]', submitted_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT, UNIQUE(plan_id, period_key));
CREATE INDEX IF NOT EXISTS idx_check_tasks_executor_date ON check_tasks(executor_id, planned_date);
CREATE TABLE IF NOT EXISTS exception_orders (id TEXT PRIMARY KEY, order_no TEXT NOT NULL, task_id TEXT, task_no TEXT, room_name TEXT, room_name_th TEXT, item_name TEXT, item_name_th TEXT, level TEXT NOT NULL, description TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]', reporter_id TEXT NOT NULL, reporter_name TEXT NOT NULL, reporter_name_th TEXT, handler_id TEXT, handler_name TEXT, handler_name_th TEXT, handle_note TEXT, handle_photos TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', acceptor_id TEXT, acceptor_name TEXT, acceptor_name_th TEXT, accept_note TEXT, closed_at TEXT, _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE INDEX IF NOT EXISTS idx_exception_orders_status ON exception_orders(status);
CREATE TABLE IF NOT EXISTS reminder_settings (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, webhook TEXT, public_url TEXT, _updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS task_reminders (task_id TEXT PRIMARY KEY, feishu_user_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, lease_until TEXT, last_error TEXT, _created_at TEXT NOT NULL, sent_at TEXT);
CREATE INDEX IF NOT EXISTS idx_task_reminders_due ON task_reminders(status, next_attempt_at);
CREATE TABLE IF NOT EXISTS admin_alerts (id TEXT PRIMARY KEY, event_type TEXT NOT NULL, task_id TEXT NOT NULL, recipients TEXT NOT NULL DEFAULT '[]', items TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, lease_until TEXT, last_error TEXT, _created_at TEXT NOT NULL, sent_at TEXT, UNIQUE(event_type, task_id));
CREATE INDEX IF NOT EXISTS idx_admin_alerts_due ON admin_alerts(status, next_attempt_at);
CREATE TABLE IF NOT EXISTS assignment_events (id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, from_user_id TEXT, to_user_id TEXT NOT NULL, actor_user_id TEXT NOT NULL, _created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_assignment_events_entity ON assignment_events(entity_type, entity_id);
CREATE TABLE IF NOT EXISTS inspection_records (id TEXT PRIMARY KEY, room_name TEXT NOT NULL, inspector_id TEXT NOT NULL, inspector_name TEXT NOT NULL, status TEXT NOT NULL, remark TEXT, items TEXT NOT NULL DEFAULT '[]', _created_at TEXT NOT NULL, _created_by TEXT, _updated_at TEXT NOT NULL, _updated_by TEXT);
CREATE INDEX IF NOT EXISTS idx_inspection_records_created_at ON inspection_records(_created_at);
`;

const MIGRATION_COLUMNS: Record<string, string[]> = {
  users: ['name_th TEXT', 'must_change_password INTEGER NOT NULL DEFAULT 0', 'session_version INTEGER NOT NULL DEFAULT 0'], rooms: ['name_th TEXT', 'address_th TEXT', 'owner_name_th TEXT'],
  check_items: ['name_th TEXT', 'category_th TEXT', 'standard_th TEXT', 'method_th TEXT'],
  check_templates: ['name_th TEXT', 'description_th TEXT'], check_plans: ['name_th TEXT', 'executor_name_th TEXT'],
  check_tasks: ['plan_name_th TEXT', 'room_name_th TEXT', 'executor_name_th TEXT'],
  exception_orders: ['room_name_th TEXT', 'item_name_th TEXT', 'reporter_name_th TEXT', 'handler_name_th TEXT', 'acceptor_name_th TEXT'],
};

function migrateSchema(sqlite: Database.Database): void {
  const current = sqlite.pragma('user_version', { simple: true }) as number;
  for (const [table, definitions] of Object.entries(MIGRATION_COLUMNS)) {
    const columns = new Set((sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((column) => column.name));
    for (const definition of definitions) {
      const column = definition.split(' ')[0];
      if (!columns.has(column)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
    }
  }
  if (current < 4) {
    sqlite.prepare("UPDATE users SET enabled = 0 WHERE id IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')").run();
    sqlite.prepare("UPDATE check_plans SET enabled = 0 WHERE id = '40000000-0000-4000-8000-000000000001' OR executor_id IN ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')").run();
  }
  if (current < CURRENT_SCHEMA_VERSION) sqlite.pragma(`user_version = ${CURRENT_SCHEMA_VERSION}`);
}

export function createLocalDatabase(path: string): LocalDatabaseHandle {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('journal_mode = WAL');
  sqlite.transaction(() => {
    sqlite.exec(CREATE_SCHEMA_SQL);
    migrateSchema(sqlite);
  })();
  return { db: drizzle(sqlite, { schema }), close: () => sqlite.close() };
}

export function defaultDataDirectory(): string {
  const override = process.env.DCINSPECT_DATA_DIR;
  if (override !== undefined) {
    if (!override.trim()) throw new Error('DCINSPECT_DATA_DIR must not be empty.');
    return resolve(override);
  }
  return resolve(process.cwd(), '..', 'localdata');
}

export function defaultDatabasePath(): string {
  return join(defaultDataDirectory(), 'dcinspect.sqlite');
}
