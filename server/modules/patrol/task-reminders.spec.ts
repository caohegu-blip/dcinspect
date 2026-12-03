import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createLocalDatabase } from '@server/database/database';
import { checkPlans, checkTasks, checkTemplates, rooms, taskReminders, users } from '@server/database/schema';
import { CheckTasksService } from './check-tasks.service';
import { FeishuTaskReminderService, buildTaskCard, loadReminderConfig } from './task-reminders.service';

const directories: string[] = [];
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true }); });
const config = { webhook: 'https://open.feishu.cn/open-apis/bot/v2/hook/00000000-0000-0000-0000-000000000000', publicUrl: 'https://example.invalid/' };

function fixture(file = ':memory:') {
  const handle = createLocalDatabase(file);
  const planId = randomUUID();
  const templateId = randomUUID();
  const roomIds = [randomUUID(), randomUUID()];
  handle.db.insert(users).values({ id: 'worker', username: 'worker', passwordHash: 'hash', name: '值班人', employeeId: 'E-007', role: 'inspector' }).run();
  for (const [index, id] of roomIds.entries()) handle.db.insert(rooms).values({ id, code: `R-${index}`, name: `机房${index}` }).run();
  handle.db.insert(checkTemplates).values({ id: templateId, name: '模板', itemIds: [] }).run();
  handle.db.insert(checkPlans).values({ id: planId, name: '日常巡检', templateId, executorId: 'worker', executorName: '值班人', roomIds, cronExpression: '0 9 * * *' }).run();
  return { handle, planId, roomIds };
}

describe('Feishu task reminder outbox', () => {
  it('prefers persisted page settings over environment values, including an explicit disable', () => {
    const oldHook = process.env.FEISHU_TASK_WEBHOOK_URL;
    const oldUrl = process.env.DCINSPECT_PUBLIC_URL;
    const { handle } = fixture();
    try {
      process.env.FEISHU_TASK_WEBHOOK_URL = config.webhook;
      process.env.DCINSPECT_PUBLIC_URL = config.publicUrl;
      const worker = new FeishuTaskReminderService(handle.db);
      vi.spyOn(worker, 'wake').mockImplementation(() => {});
      expect(worker.getSettings()).toMatchObject({ source: 'environment', enabled: true });
      worker.saveSettings({ enabled: false });
      expect(worker.getSettings()).toMatchObject({ source: 'page', enabled: false, configured: true });
      expect(worker.enabled).toBe(false);
      process.env.FEISHU_TASK_WEBHOOK_URL = 'invalid-env';
      expect(worker.enabled).toBe(false);
      const pageHook = config.webhook.replace('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111');
      worker.saveSettings({ enabled: true, webhook: pageHook, publicUrl: 'https://page.example.invalid' });
      expect(worker.config).toEqual({ webhook: pageHook, publicUrl: 'https://page.example.invalid' });
    } finally {
      if (oldHook === undefined) delete process.env.FEISHU_TASK_WEBHOOK_URL; else process.env.FEISHU_TASK_WEBHOOK_URL = oldHook;
      if (oldUrl === undefined) delete process.env.DCINSPECT_PUBLIC_URL; else process.env.DCINSPECT_PUBLIC_URL = oldUrl;
      handle.close();
    }
  });

  it('retains administrator settings across a SQLite restart', () => {
    const directory = mkdtempSync(join(tmpdir(), 'reminder-config-')); directories.push(directory);
    const path = join(directory, 'local.sqlite');
    const { handle } = fixture(path);
    new FeishuTaskReminderService(handle.db, null).saveSettings({ enabled: true, webhook: config.webhook, publicUrl: config.publicUrl });
    handle.close();
    const reopened = createLocalDatabase(path);
    try {
      const worker = new FeishuTaskReminderService(reopened.db);
      expect(worker.getSettings()).toMatchObject({ source: 'page', enabled: true, configured: true });
      expect(worker.config).toEqual({ webhook: config.webhook, publicUrl: 'https://example.invalid' });
    } finally { reopened.close(); }
  });

  it('enqueues only newly inserted tasks for both generation modes and snapshots employee IDs', async () => {
    const { handle, planId } = fixture();
    const worker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(worker, 'wake').mockImplementation(() => {});
    const tasks = new CheckTasksService(handle.db, worker);
    expect(await tasks.generateForPlan(planId)).toBe(2);
    expect(await tasks.generateForPlan(planId)).toBe(0);
    expect(await tasks.generateForPlan(planId, (await import('./patrol-time')).bangkokNow())).toBe(2);
    const rows = handle.db.select().from(taskReminders).all();
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.feishuUserId)).toEqual(['E-007', 'E-007', 'E-007', 'E-007']);
    handle.db.update(users).set({ employeeId: 'NEW' }).where(eq(users.id, 'worker')).run();
    expect(handle.db.select().from(taskReminders).all().map((row) => row.feishuUserId)).toContain('E-007');
    handle.close();
  });

  it('rolls back task creation when inserting its reminder fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'reminder-rollback-')); directories.push(directory);
    const path = join(directory, 'local.sqlite');
    const { handle, planId } = fixture(path);
    const raw = new Database(path);
    raw.exec("CREATE TRIGGER reject_reminder BEFORE INSERT ON task_reminders BEGIN SELECT RAISE(ABORT, 'REMINDER_INSERT_FAILED'); END;");
    raw.close();
    const worker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(worker, 'wake').mockImplementation(() => {});
    await expect(new CheckTasksService(handle.db, worker).generateForPlan(planId)).rejects.toThrow('REMINDER_INSERT_FAILED');
    expect(handle.db.select().from(checkTasks).all()).toHaveLength(0);
    expect(handle.db.select().from(taskReminders).all()).toHaveLength(0);
    handle.close();
  });

  it('does not enqueue when notifications are disabled and upgrades persisted files', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'reminders-')); directories.push(directory);
    const path = join(directory, 'local.sqlite');
    const { handle, planId } = fixture(path);
    const tasks = new CheckTasksService(handle.db, new FeishuTaskReminderService(handle.db, null));
    expect(await tasks.generateForPlan(planId)).toBe(2);
    expect(handle.db.select().from(taskReminders).all()).toHaveLength(0);
    handle.close();
    const reopened = createLocalDatabase(path);
    expect(reopened.db.select().from(checkTasks).all()).toHaveLength(2);
    expect(reopened.db.select().from(taskReminders).all()).toHaveLength(0);
    reopened.close();
  });

  it('formats a real mention and safe task link without interpreting user-supplied markup', () => {
    const card = buildTaskCard({ id: 'abc', taskNo: 'T1', planName: '<at id=all>', roomName: '机房', executorName: '值班人', deadline: '2026-12-03T02:00:00.000Z', plannedDate: '2026-12-03' }, 'E-007', config.publicUrl);
    const text = JSON.stringify(card);
    expect(text).toContain('<at id=E-007></at>');
    expect(text).not.toContain('<at id=all>');
    expect(text).toContain('＜at id=all＞');
    expect(text).toContain('https://example.invalid/tasks/abc/execute');
  });

  it('never turns an employee number into an everyone mention or another identity', () => {
    const task = { id: 'abc', taskNo: 'T1', planName: '巡检', roomName: '机房', executorName: '执行人', deadline: '2026-12-03T02:00:00.000Z', plannedDate: '2026-12-03' };
    expect(() => buildTaskCard(task, 'all', config.publicUrl)).toThrow(/FEISHU_USER_ID/);
    expect(() => buildTaskCard(task, 'E/007', config.publicUrl)).toThrow(/FEISHU_USER_ID/);
  });

  it('fails invalid mention identifiers without retrying or notifying everyone', async () => {
    const { handle, planId } = fixture();
    const worker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(worker, 'wake').mockImplementation(() => {});
    await new CheckTasksService(handle.db, worker).generateForPlan(planId);
    handle.db.update(taskReminders).set({ feishuUserId: 'all' }).run();
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    await worker.drain();
    expect(handle.db.select().from(taskReminders).all().every((row) => row.status === 'failed')).toBe(true);
    expect(send).not.toHaveBeenCalled();
    handle.close();
  });

  it('marks success only on Feishu business success and retries HTTP and business failures', async () => {
    const { handle, planId } = fixture();
    const worker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(worker, 'wake').mockImplementation(() => {});
    await new CheckTasksService(handle.db, worker).generateForPlan(planId);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{"code": 19001, "msg": "failure"}', { status: 200 }))
      .mockResolvedValueOnce(new Response('oops', { status: 503 }))
      .mockImplementation(() => Promise.resolve(new Response('{"code": 0, "msg": "success"}', { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    await worker.drain();
    expect(handle.db.select().from(taskReminders).all().map((row) => row.attempts)).toEqual([1, 1]);
    expect(handle.db.select().from(taskReminders).all().every((row) => row.status === 'pending')).toBe(true);
    handle.db.update(taskReminders).set({ nextAttemptAt: '2000-01-01T00:00:00.000Z' }).run();
    await worker.drain();
    expect(handle.db.select().from(taskReminders).all().every((row) => row.status === 'sent')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
    handle.close();
  });

  it('does not exceed the retry limit when the last attempt lease expires', async () => {
    const { handle, planId } = fixture();
    const worker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(worker, 'wake').mockImplementation(() => {});
    await new CheckTasksService(handle.db, worker).generateForPlan(planId);
    handle.db.update(taskReminders).set({ status: 'sending', attempts: 8, leaseUntil: '2000-01-01T00:00:00.000Z' }).run();
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    await worker.drain();
    expect(send).not.toHaveBeenCalled();
    expect(handle.db.select().from(taskReminders).all().every((row) => row.status === 'failed' && row.attempts === 8)).toBe(true);
    handle.close();
  });

  it('skips completed tasks and recovers an expired sending lease after restart', async () => {
    const { handle, planId } = fixture();
    const initialWorker = new FeishuTaskReminderService(handle.db, config);
    vi.spyOn(initialWorker, 'wake').mockImplementation(() => {});
    await new CheckTasksService(handle.db, initialWorker).generateForPlan(planId);
    const rows = handle.db.select().from(taskReminders).all();
    handle.db.update(checkTasks).set({ status: 'completed' }).where(eq(checkTasks.id, rows[0].taskId)).run();
    handle.db.update(taskReminders).set({ status: 'sending', leaseUntil: '2000-01-01T00:00:00.000Z' }).where(eq(taskReminders.taskId, rows[1].taskId)).run();
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"code":0}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await new FeishuTaskReminderService(handle.db, config).drain();
    expect(handle.db.select().from(taskReminders).all().map((row) => row.status)).toEqual(['skipped', 'sent']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    handle.close();
  });

  it('posts a card to a local HTTP stand-in and persists delivery', async () => {
    const { handle, planId } = fixture();
    const bodies: unknown[] = [];
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => { body += chunk.toString(); });
      request.on('end', () => {
        bodies.push(JSON.parse(body));
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end('{"code":0,"msg":"success"}');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No local test port');
      const worker = new FeishuTaskReminderService(handle.db, { ...config, webhook: `http://127.0.0.1:${address.port}/hook` });
      vi.spyOn(worker, 'wake').mockImplementation(() => {});
      expect(await new CheckTasksService(handle.db, worker).generateForPlan(planId)).toBe(2);
      await worker.drain();
      expect(bodies).toHaveLength(2);
      expect(bodies[0]).toMatchObject({ msg_type: 'interactive' });
      expect(handle.db.select().from(taskReminders).all().every((row) => row.status === 'sent')).toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      handle.close();
    }
  });

  it('rejects partial or unsafe runtime configuration without printing the secret', () => {
    expect(loadReminderConfig({})).toBeNull();
    expect(() => loadReminderConfig({ FEISHU_TASK_WEBHOOK_URL: config.webhook })).toThrow(/DCINSPECT_PUBLIC_URL/);
    expect(() => loadReminderConfig({ FEISHU_TASK_WEBHOOK_URL: 'https://evil.invalid/open-apis/bot/v2/hook/token', DCINSPECT_PUBLIC_URL: config.publicUrl })).toThrow(/FEISHU_TASK_WEBHOOK_URL/);
  });
});
