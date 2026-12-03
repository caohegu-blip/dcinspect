import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createLocalDatabase } from '@server/database/database';
import { adminAlerts, checkTasks, exceptionOrders, users } from '@server/database/schema';
import { CheckTasksService } from './check-tasks.service';
import { FeishuTaskReminderService } from './task-reminders.service';

const config = { webhook: 'http://127.0.0.1:23456/hook', publicUrl: 'https://example.invalid' };
const item = (name: string) => ({ itemId: randomUUID(), name, category: '环境', standard: '', method: '', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'urgent', sort: 0, result: '', value: '', description: '', photos: [], remark: '' });
const actor = { id: 'inspector', name: '巡检员', nameTh: null, role: 'inspector' as const };
function fixture(deadline = new Date(Date.now() + 3600_000).toISOString()) {
  const handle = createLocalDatabase(':memory:');
  const worker = new FeishuTaskReminderService(handle.db, config);
  vi.spyOn(worker, 'wake').mockImplementation(() => {});
  for (const [id, employeeId, role, enabled] of [['admin-1', 'A-001', 'admin', true], ['admin-2', 'A-002', 'admin', true], ['disabled', 'A-003', 'admin', false], ['inspector', 'I-001', 'inspector', true]] as const) {
    handle.db.insert(users).values({ id, username: id, passwordHash: 'hash', employeeId, name: id, role, enabled }).run();
  }
  const id = randomUUID();
  handle.db.insert(checkTasks).values({ id, taskNo: 'TASK-01', periodKey: id, executorId: 'inspector', executorName: '巡检员', roomName: '一号机房', plannedDate: '2026-12-03', deadline, status: 'pending', items: [item('温度'), item('空调')] }).run();
  return { handle, worker, service: new CheckTasksService(handle.db, worker), id };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function abnormalItems(handle: ReturnType<typeof createLocalDatabase>) {
  return (handle.db.select().from(checkTasks).get()!.items as ReturnType<typeof item>[]).map((entry) => ({ ...entry, result: 'abnormal', description: '异常描述' }));
}

describe('admin event alerts', () => {
  it('sends a single abnormal summary with mentions of all enabled admins', async () => {
    const { handle, worker, service, id } = fixture();
    await service.submit(id, actor, { items: abnormalItems(handle) });
    expect(handle.db.select().from(exceptionOrders).all()).toHaveLength(2);
    expect(handle.db.select().from(adminAlerts).all()).toHaveLength(1);
    const send = vi.fn().mockResolvedValue(new Response('{"code":0}', { status: 200 })); vi.stubGlobal('fetch', send);
    await worker.drainAdminAlerts();
    const body = JSON.stringify(JSON.parse(send.mock.calls[0][1].body));
    expect(body).toContain('温度'); expect(body).toContain('空调');
    expect(body).toContain('紧急');
    expect(body).toContain('巡检员');
    expect(body).toContain('2026-12-03');
    expect(body).toContain('<at id=A-001></at>'); expect(body).toContain('<at id=A-002></at>');
    expect(body).not.toContain('A-003'); expect(body).not.toContain('I-001');
    expect(body).toContain('https://example.invalid/exceptions');
    expect(handle.db.select().from(adminAlerts).get()?.status).toBe('sent');
    handle.close();
  });

  it('does not enqueue normal submissions and skips a fully dispatched alert', async () => {
    const first = fixture();
    await first.service.submit(first.id, actor, { items: first.handle.db.select().from(checkTasks).get()!.items as ReturnType<typeof item>[] });
    expect(first.handle.db.select().from(adminAlerts).all()).toHaveLength(0);
    first.handle.close();
    const next = fixture();
    await next.service.submit(next.id, actor, { items: abnormalItems(next.handle) });
    next.handle.db.update(exceptionOrders).set({ status: 'processing' }).run();
    const send = vi.fn(); vi.stubGlobal('fetch', send);
    await next.worker.drainAdminAlerts();
    expect(send).not.toHaveBeenCalled();
    expect(next.handle.db.select().from(adminAlerts).get()?.status).toBe('skipped');
    next.handle.close();
  });

  it('enqueues only the first overdue transition, and skips reminders after completion', async () => {
    const { handle, worker, service, id } = fixture('2020-01-01T00:00:00.000Z');
    expect(await service.markOverdueTasks()).toBe(1);
    expect(await service.markOverdueTasks()).toBe(0);
    expect(handle.db.select().from(adminAlerts).all()).toHaveLength(1);
    const send = vi.fn().mockResolvedValue(new Response('{"code":0}', { status: 200 })); vi.stubGlobal('fetch', send);
    await worker.drainAdminAlerts();
    expect(JSON.stringify(JSON.parse(send.mock.calls[0][1].body))).toContain('https://example.invalid/tasks');
    handle.db.update(checkTasks).set({ status: 'completed' }).where(eq(checkTasks.id, id)).run();
    handle.close();
    const next = fixture('2020-01-01T00:00:00.000Z');
    await next.service.markOverdueTasks(); next.handle.db.update(checkTasks).set({ status: 'completed' }).run();
    vi.stubGlobal('fetch', vi.fn()); await next.worker.drainAdminAlerts();
    expect(next.handle.db.select().from(adminAlerts).get()?.status).toBe('skipped');
    next.handle.close();
  });

  it('retries after a fixed minute and stops after eight failed attempts', async () => {
    const { handle, worker, service } = fixture('2020-01-01T00:00:00.000Z');
    await service.markOverdueTasks();
    const send = vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 })); vi.stubGlobal('fetch', send);
    for (let attempt = 1; attempt <= 8; attempt++) {
      const before = Date.now(); await worker.drainAdminAlerts();
      const row = handle.db.select().from(adminAlerts).get()!;
      expect(row.attempts).toBe(attempt);
      expect(row.status).toBe(attempt === 8 ? 'failed' : 'pending');
      if (attempt < 8) {
        expect(new Date(row.nextAttemptAt).getTime() - before).toBeGreaterThanOrEqual(60_000);
        expect(new Date(row.nextAttemptAt).getTime() - before).toBeLessThan(61_000);
        handle.db.update(adminAlerts).set({ nextAttemptAt: '2000-01-01T00:00:00.000Z' }).run();
      }
    }
    await worker.drainAdminAlerts(); expect(send).toHaveBeenCalledTimes(8);
    handle.close();
  });

  it('keeps task pending when overdue alert insert fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'alert-rollback-'));
    const path = join(directory, 'data.sqlite');
    const handle = createLocalDatabase(path);
    const id = randomUUID();
    handle.db.insert(checkTasks).values({ id, taskNo: 'ROLLBACK', periodKey: id, executorId: 'inspector', plannedDate: '2026-12-03', deadline: '2020-01-01T00:00:00.000Z', status: 'pending', items: [] }).run();
    handle.db.insert(users).values({ id: 'admin', username: 'admin', passwordHash: 'hash', employeeId: 'A-001', name: '管理员', role: 'admin' }).run();
    const raw = new Database(path);
    raw.exec("CREATE TRIGGER fail_alert BEFORE INSERT ON admin_alerts BEGIN SELECT RAISE(ABORT, 'ALERT_INSERT_FAILED'); END;");
    const worker = new FeishuTaskReminderService(handle.db, config);
    await expect(new CheckTasksService(handle.db, worker).markOverdueTasks()).rejects.toThrow('ALERT_INSERT_FAILED');
    expect(handle.db.select().from(checkTasks).get()?.status).toBe('pending');
    expect(handle.db.select().from(adminAlerts).all()).toHaveLength(0);
    raw.close(); handle.close(); rmSync(directory, { recursive: true, force: true });
  });

  it('recovers a leased message after a database restart', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'alert-restart-'));
    const path = join(directory, 'data.sqlite');
    const handle = createLocalDatabase(path);
    const id = randomUUID();
    handle.db.insert(checkTasks).values({ id, taskNo: 'RESTART', periodKey: id, executorId: 'inspector', plannedDate: '2026-12-03', deadline: '2020-01-01T00:00:00.000Z', status: 'pending', items: [] }).run();
    handle.db.insert(users).values({ id: 'admin', username: 'admin', passwordHash: 'hash', employeeId: 'A-001', name: '管理员', role: 'admin' }).run();
    const enqueueWorker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(enqueueWorker, 'wake').mockImplementation(() => {});
    await new CheckTasksService(handle.db, enqueueWorker).markOverdueTasks();
    handle.db.update(adminAlerts).set({ status: 'sending', attempts: 1, leaseUntil: '2000-01-01T00:00:00.000Z' }).run();
    handle.close();
    const reopened = createLocalDatabase(path);
    const send = vi.fn().mockResolvedValue(new Response('{"code":0}', { status: 200 })); vi.stubGlobal('fetch', send);
    await new FeishuTaskReminderService(reopened.db, config).drainAdminAlerts();
    expect(send).toHaveBeenCalledTimes(1);
    expect(reopened.db.select().from(adminAlerts).get()?.status).toBe('sent');
    reopened.close(); rmSync(directory, { recursive: true, force: true });
  });

  it('bounds persisted abnormal summaries independently of full exception records', async () => {
    const { handle, service, id } = fixture();
    const items = abnormalItems(handle).map((entry) => ({ ...entry, description: '长'.repeat(1000) }));
    await service.submit(id, actor, { items });
    expect(handle.db.select().from(exceptionOrders).get()?.description).toHaveLength(1000);
    expect(handle.db.select().from(adminAlerts).get()?.items[0].description.length).toBeLessThanOrEqual(200);
    handle.close();
  });
});
