import { randomUUID } from 'node:crypto';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { TaskCheckItem } from '@shared/api.interface';

const id = () => text('id').primaryKey().$defaultFn(randomUUID);
const createdAt = () => text('_created_at').notNull().$defaultFn(() => new Date().toISOString());
const updatedAt = () => text('_updated_at').notNull().$defaultFn(() => new Date().toISOString());
const jsonArray = <T>(name: string) => text(name, { mode: 'json' }).$type<T[]>().notNull().default([]);

export const seedRepairMarkers = sqliteTable('seed_repair_markers', {
  id: text('id').primaryKey(),
});

export const users = sqliteTable('users', {
  id: id(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  nameTh: text('name_th'),
  employeeId: text('employee_id').notNull().unique(),
  role: text('role', { enum: ['admin', 'inspector'] }).notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(false),
  sessionVersion: integer('session_version').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const assignmentEvents = sqliteTable('assignment_events', {
  id: id(),
  entityType: text('entity_type', { enum: ['task', 'exception'] }).notNull(),
  entityId: text('entity_id').notNull(),
  fromUserId: text('from_user_id'),
  toUserId: text('to_user_id').notNull(),
  actorUserId: text('actor_user_id').notNull(),
  createdAt: createdAt(),
}, (table) => [index('idx_assignment_events_entity').on(table.entityType, table.entityId)]);

export const exceptionOrders = sqliteTable('exception_orders', {
  id: id(),
  orderNo: text('order_no').notNull(),
  taskId: text('task_id'),
  taskNo: text('task_no'),
  roomName: text('room_name'),
  roomNameTh: text('room_name_th'),
  itemName: text('item_name'),
  itemNameTh: text('item_name_th'),
  level: text('level').notNull(),
  description: text('description').notNull(),
  photos: jsonArray<string>('photos'),
  reporterId: text('reporter_id').notNull(),
  reporterName: text('reporter_name').notNull(),
  reporterNameTh: text('reporter_name_th'),
  handlerId: text('handler_id'),
  handlerName: text('handler_name'),
  handlerNameTh: text('handler_name_th'),
  handleNote: text('handle_note'),
  handlePhotos: jsonArray<string>('handle_photos'),
  status: text('status').notNull().default('open'),
  acceptorId: text('acceptor_id'),
  acceptorName: text('acceptor_name'),
  acceptorNameTh: text('acceptor_name_th'),
  acceptNote: text('accept_note'),
  closedAt: text('closed_at'),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
}, (table) => [index('idx_exception_orders_status').on(table.status)]);

export const checkTasks = sqliteTable('check_tasks', {
  id: id(),
  taskNo: text('task_no').notNull(),
  planId: text('plan_id'),
  planName: text('plan_name'),
  planNameTh: text('plan_name_th'),
  roomId: text('room_id'),
  roomName: text('room_name'),
  roomNameTh: text('room_name_th'),
  frequency: text('frequency'),
  periodKey: text('period_key').notNull(),
  executorId: text('executor_id').notNull(),
  executorName: text('executor_name'),
  executorNameTh: text('executor_name_th'),
  plannedDate: text('planned_date').notNull(),
  deadline: text('deadline').notNull(),
  status: text('status').notNull().default('pending'),
  items: jsonArray<TaskCheckItem>('items'),
  submittedAt: text('submitted_at'),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
}, (table) => [
  uniqueIndex('uq_check_tasks_period').on(table.planId, table.periodKey),
  index('idx_check_tasks_executor_date').on(table.executorId, table.plannedDate),
]);

export const reminderSettings = sqliteTable('reminder_settings', {
  id: text('id').primaryKey(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  webhook: text('webhook'),
  publicUrl: text('public_url'),
  updatedAt: updatedAt(),
});

export const taskReminders = sqliteTable('task_reminders', {
  taskId: text('task_id').primaryKey(),
  feishuUserId: text('feishu_user_id').notNull(),
  status: text('status', { enum: ['pending', 'sending', 'sent', 'failed', 'skipped'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: text('next_attempt_at').notNull(),
  leaseUntil: text('lease_until'),
  lastError: text('last_error'),
  createdAt: createdAt(),
  sentAt: text('sent_at'),
}, (table) => [index('idx_task_reminders_due').on(table.status, table.nextAttemptAt)]);

export type AdminAlertItem = { id: string; name: string; level: string; description: string };
export type AdminAlertRecipient = { employeeId: string; name: string };
export const adminAlerts = sqliteTable('admin_alerts', {
  id: id(),
  eventType: text('event_type', { enum: ['abnormal', 'overdue'] }).notNull(),
  taskId: text('task_id').notNull(),
  recipients: jsonArray<AdminAlertRecipient>('recipients'),
  items: jsonArray<AdminAlertItem>('items'),
  status: text('status', { enum: ['pending', 'sending', 'sent', 'failed', 'skipped'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: text('next_attempt_at').notNull(),
  leaseUntil: text('lease_until'),
  lastError: text('last_error'),
  createdAt: createdAt(),
  sentAt: text('sent_at'),
}, (table) => [uniqueIndex('uq_admin_alerts_event_task').on(table.eventType, table.taskId), index('idx_admin_alerts_due').on(table.status, table.nextAttemptAt)]);

export const checkPlans = sqliteTable('check_plans', {
  id: id(),
  name: text('name').notNull(),
  nameTh: text('name_th'),
  templateId: text('template_id').notNull(),
  executorId: text('executor_id').notNull(),
  executorName: text('executor_name').notNull(),
  executorNameTh: text('executor_name_th'),
  deadlineHours: integer('deadline_hours').notNull().default(2),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  roomIds: jsonArray<string>('room_ids'),
  cronExpression: text('cron_expression').notNull(),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
});

export const checkTemplates = sqliteTable('check_templates', {
  id: id(),
  name: text('name').notNull(),
  nameTh: text('name_th'),
  description: text('description'),
  descriptionTh: text('description_th'),
  itemIds: jsonArray<string>('item_ids'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
});

export const checkItems = sqliteTable('check_items', {
  id: id(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  nameTh: text('name_th'),
  category: text('category').notNull(),
  categoryTh: text('category_th'),
  standard: text('standard'),
  standardTh: text('standard_th'),
  method: text('method'),
  methodTh: text('method_th'),
  resultType: text('result_type').notNull().default('normal_abnormal'),
  unit: text('unit'),
  minValue: text('min_value'),
  maxValue: text('max_value'),
  required: integer('required', { mode: 'boolean' }).notNull().default(true),
  photoMode: text('photo_mode').notNull().default('none'),
  photoCount: integer('photo_count').notNull().default(1),
  exceptionLevel: text('exception_level').notNull().default('normal'),
  sort: integer('sort').notNull().default(0),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
});

export const rooms = sqliteTable('rooms', {
  id: id(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  nameTh: text('name_th'),
  address: text('address'),
  addressTh: text('address_th'),
  lat: text('lat'),
  lng: text('lng'),
  ownerId: text('owner_id'),
  ownerName: text('owner_name'),
  ownerNameTh: text('owner_name_th'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
});

export const inspectionRecords = sqliteTable('inspection_records', {
  id: id(),
  roomName: text('room_name').notNull(),
  inspectorId: text('inspector_id').notNull(),
  inspectorName: text('inspector_name').notNull(),
  status: text('status').notNull(),
  remark: text('remark'),
  items: jsonArray<Record<string, unknown>>('items'),
  createdAt: createdAt(),
  createdBy: text('_created_by'),
  updatedAt: updatedAt(),
  updatedBy: text('_updated_by'),
}, (table) => [index('idx_inspection_records_created_at').on(table.createdAt)]);

export const checkItemsTable = checkItems;
export const checkPlansTable = checkPlans;
export const checkTasksTable = checkTasks;
export const checkTemplatesTable = checkTemplates;
export const exceptionOrdersTable = exceptionOrders;
export const inspectionRecordsTable = inspectionRecords;
export const roomsTable = rooms;
