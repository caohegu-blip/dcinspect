import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import { and, eq, gte, inArray, lte, or } from 'drizzle-orm';
import { LOCAL_DATABASE, type LocalDatabase } from '@server/database/database';
import { adminAlerts, checkTasks, exceptionOrders, reminderSettings, taskReminders, type AdminAlertItem, type AdminAlertRecipient } from '@server/database/schema';
import { toBangkok } from './patrol-time';

export type ReminderConfig = { webhook: string; publicUrl: string };
type TaskCardInput = Pick<typeof checkTasks.$inferSelect, 'id' | 'taskNo' | 'planName' | 'roomName' | 'executorName' | 'deadline' | 'plannedDate'>;
const MAX_ATTEMPTS = 8;
const LEASE_MS = 60_000;
const FETCH_TIMEOUT_MS = 8_000;
const SCAN_MS = 30_000;
const BATCH_SIZE = 20;

function validWebhook(webhook: string): boolean {
  try {
    const hook = new URL(webhook);
    return hook.protocol === 'https:' && hook.hostname === 'open.feishu.cn' && /^\/open-apis\/bot\/v2\/hook\/[0-9a-f-]{36}$/.test(hook.pathname) && !hook.username && !hook.password && !hook.search && !hook.hash && !hook.port;
  } catch { return false; }
}

function validPublicUrl(publicUrl: string): boolean {
  try {
    const site = new URL(publicUrl);
    return ['https:', 'http:'].includes(site.protocol) && Boolean(site.hostname) && !site.username && !site.password && !site.search && !site.hash && site.pathname === '/';
  } catch { return false; }
}

export function loadReminderConfig(env: Record<string, string | undefined> = process.env): ReminderConfig | null {
  const webhook = env.FEISHU_TASK_WEBHOOK_URL?.trim();
  const publicUrl = env.DCINSPECT_PUBLIC_URL?.trim();
  if (!webhook && !publicUrl) return null;
  if (!webhook || !publicUrl) throw new Error('FEISHU_TASK_WEBHOOK_URL and DCINSPECT_PUBLIC_URL must both be configured.');
  if (!validWebhook(webhook)) throw new Error('FEISHU_TASK_WEBHOOK_URL must be an HTTPS Feishu bot hook URL.');
  if (!validPublicUrl(publicUrl)) throw new Error('DCINSPECT_PUBLIC_URL must be a public HTTP(S) site origin without a path.');
  return { webhook, publicUrl: new URL(publicUrl).origin };
}

function safeText(value: string | null, max = 100): string {
  return (value || '—').slice(0, max).replace(/[<>]/g, (char) => char === '<' ? '＜' : '＞').replace(/[\\`*_[\]]/g, (char) => `\\${char}`).replace(/\r?\n/g, ' ');
}

export function buildTaskCard(task: TaskCardInput, feishuUserId: string, publicUrl: string) {
  const link = new URL(`/tasks/${encodeURIComponent(task.id)}/execute`, publicUrl).toString();
  const deadline = toBangkok(new Date(task.deadline)).format('YYYY-MM-DD HH:mm');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(feishuUserId) || feishuUserId.toLowerCase() === 'all') throw new Error('INVALID_FEISHU_USER_ID');
  const mentionId = feishuUserId;
  return {
    msg_type: 'interactive',
    card: {
      header: { title: { tag: 'plain_text', content: '待点检任务' }, template: 'blue' },
      elements: [
        { tag: 'div', text: { tag: 'lark_md', content: `**任务编号：** ${safeText(task.taskNo)}\n**计划：** ${safeText(task.planName)}\n**机房：** ${safeText(task.roomName)}\n**执行人：** <at id=${mentionId}></at>（${safeText(task.executorName)}）\n**计划日期：** ${safeText(task.plannedDate)}\n**截止时间：** ${deadline}（曼谷时间）` } },
        { tag: 'action', actions: [{ tag: 'button', text: { tag: 'plain_text', content: '去点检' }, type: 'primary', url: link }] },
      ],
    },
  };
}

function buildAdminCard(eventType: 'abnormal' | 'overdue', task: typeof checkTasks.$inferSelect, recipients: AdminAlertRecipient[], items: AdminAlertItem[], publicUrl: string) {
  if (!recipients.length || recipients.some(({ employeeId }) => !/^[a-zA-Z0-9_-]{1,64}$/.test(employeeId) || employeeId.toLowerCase() === 'all')) {
    throw new Error('INVALID_ADMIN_RECIPIENT');
  }
  const mentions = recipients.map(({ employeeId, name }) => `<at id=${employeeId}></at>（${safeText(name, 40)}）`).join(' ');
  const intro = eventType === 'abnormal'
    ? `**执行人：** ${safeText(task.executorName)}\n**异常数量：** ${items.length}\n${items.slice(0, 10).map(({ name, level, description }) => `• ${safeText(name, 50)}（${level === 'urgent' ? '紧急' : level === 'important' ? '重要' : '一般'}）：${safeText(description, 90)}`).join('\n')}${items.length > 10 ? `\n另有 ${items.length - 10} 项，请进入异常处置中心查看` : ''}\n请派遣员工处理。`
    : `**执行人：** ${safeText(task.executorName)}\n**截止时间：** ${toBangkok(new Date(task.deadline)).format('YYYY-MM-DD HH:mm')}（曼谷时间）\n请督促巡检员完成点检。`;
  return {
    msg_type: 'interactive',
    card: {
      header: { title: { tag: 'plain_text', content: eventType === 'abnormal' ? '点检异常待派遣' : '点检任务已逾期' }, template: eventType === 'abnormal' ? 'red' : 'orange' },
      elements: [
        { tag: 'div', text: { tag: 'lark_md', content: `**任务编号：** ${safeText(task.taskNo)}\n**机房：** ${safeText(task.roomName)}\n**计划：** ${safeText(task.planName)}\n**计划日期：** ${safeText(task.plannedDate)}\n${intro}\n**请管理员关注：** ${mentions}` } },
        { tag: 'action', actions: [{ tag: 'button', text: { tag: 'plain_text', content: eventType === 'abnormal' ? '去异常处置中心' : '查看点检任务' }, type: 'primary', url: new URL(eventType === 'abnormal' ? '/exceptions' : '/tasks', publicUrl).toString() }] },
      ],
    },
  };
}

@Injectable()
export class FeishuTaskReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FeishuTaskReminderService.name);
  private timer?: NodeJS.Timeout;
  private wakeTimer?: NodeJS.Timeout;
  private adminRetryTimer?: NodeJS.Timeout;
  private draining = false;
  private drainingAdmins = false;
  private readonly configOverride: ReminderConfig | null | undefined;

  constructor(@Inject(LOCAL_DATABASE) private readonly db: LocalDatabase, @Optional() config?: ReminderConfig | null) {
    this.configOverride = config;
    if (config === undefined) void this.config;
  }

  get config(): ReminderConfig | null {
    if (this.configOverride !== undefined) return this.configOverride;
    const stored = this.db.select().from(reminderSettings).where(eq(reminderSettings.id, 'default')).get();
    if (stored) return stored.enabled && stored.webhook && stored.publicUrl ? { webhook: stored.webhook, publicUrl: stored.publicUrl } : null;
    return loadReminderConfig();
  }

  get enabled(): boolean { return this.config !== null; }

  getSettings(): { source: 'page' | 'environment' | 'none'; enabled: boolean; configured: boolean; webhookConfigured: boolean; publicUrl: string | null } {
    const stored = this.db.select().from(reminderSettings).where(eq(reminderSettings.id, 'default')).get();
    if (stored) return { source: 'page', enabled: stored.enabled, configured: Boolean(stored.webhook && stored.publicUrl), webhookConfigured: Boolean(stored.webhook), publicUrl: stored.publicUrl };
    const environment = loadReminderConfig();
    return { source: environment ? 'environment' : 'none', enabled: Boolean(environment), configured: Boolean(environment), webhookConfigured: Boolean(environment), publicUrl: environment?.publicUrl ?? null };
  }

  saveSettings(input: { enabled: boolean; webhook?: string; publicUrl?: string }): ReturnType<FeishuTaskReminderService['getSettings']> {
    const stored = this.db.select().from(reminderSettings).where(eq(reminderSettings.id, 'default')).get();
    const environment = stored ? null : loadReminderConfig();
    const webhook = input.webhook?.trim() || stored?.webhook || environment?.webhook || null;
    const publicUrl = input.publicUrl !== undefined ? input.publicUrl.trim() : stored?.publicUrl ?? environment?.publicUrl ?? null;
    if (webhook && !validWebhook(webhook)) throw new LocalizedHttpException('errors.reminderWebhookInvalid', {}, HttpStatus.BAD_REQUEST);
    if (publicUrl && !validPublicUrl(publicUrl)) throw new LocalizedHttpException('errors.reminderPublicUrlInvalid', {}, HttpStatus.BAD_REQUEST);
    if (input.enabled && (!webhook || !publicUrl)) throw new LocalizedHttpException('errors.reminderConfigRequired', {}, HttpStatus.BAD_REQUEST);
    this.db.insert(reminderSettings).values({ id: 'default', enabled: input.enabled, webhook, publicUrl: publicUrl ? new URL(publicUrl).origin : null })
      .onConflictDoUpdate({ target: reminderSettings.id, set: { enabled: input.enabled, webhook, publicUrl: publicUrl ? new URL(publicUrl).origin : null, updatedAt: new Date().toISOString() } }).run();
    if (input.enabled) this.wake();
    return this.getSettings();
  }

  async sendTest(): Promise<{ sent: true }> {
    const stored = this.db.select().from(reminderSettings).where(eq(reminderSettings.id, 'default')).get();
    const config = stored ? stored.webhook && stored.publicUrl ? { webhook: stored.webhook, publicUrl: stored.publicUrl } : null : loadReminderConfig();
    if (!config) throw new LocalizedHttpException('errors.reminderConfigRequired', {}, HttpStatus.BAD_REQUEST);
    try {
      await this.sendCard(config, {
        msg_type: 'interactive',
        card: { header: { title: { tag: 'plain_text', content: '点检提醒测试' }, template: 'blue' }, elements: [{ tag: 'div', text: { tag: 'plain_text', content: '这是一条管理员手动发送的测试卡片，不代表真实任务。' } }] },
      });
    } catch {
      throw new LocalizedHttpException('errors.reminderTestFailed', {}, HttpStatus.BAD_GATEWAY);
    }
    return { sent: true };
  }

  onModuleInit(): void {
    this.wake();
    this.timer = setInterval(() => { void this.drain(); void this.drainAdminAlerts(); }, SCAN_MS);
    this.timer.unref();
  }
  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    if (this.adminRetryTimer) clearTimeout(this.adminRetryTimer);
  }
  wake(): void {
    if (!this.enabled || this.wakeTimer) return;
    this.wakeTimer = setTimeout(() => { this.wakeTimer = undefined; void this.drain(); void this.drainAdminAlerts(); }, 0);
    this.wakeTimer.unref();
  }

  private scheduleAdminRetry(): void {
    if (this.adminRetryTimer) clearTimeout(this.adminRetryTimer);
    const next = this.db.select({ due: adminAlerts.nextAttemptAt }).from(adminAlerts)
      .where(eq(adminAlerts.status, 'pending')).orderBy(adminAlerts.nextAttemptAt).limit(1).get();
    if (!next || !this.enabled) return;
    this.adminRetryTimer = setTimeout(() => {
      this.adminRetryTimer = undefined;
      void this.drainAdminAlerts();
    }, Math.max(0, new Date(next.due).getTime() - Date.now()));
    this.adminRetryTimer.unref();
  }

  private async sendCard(config: ReminderConfig, card: object): Promise<void> {
    const response = await fetch(config.webhook, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
      body: JSON.stringify(card), signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || !('code' in result) || result.code !== 0) throw new Error('FEISHU_BUSINESS_ERROR');
  }

  async drain(): Promise<void> {
    if (!this.enabled || this.draining) return;
    this.draining = true;
    try {
      for (let index = 0; index < BATCH_SIZE; index++) {
        const config = this.config;
        if (!config) break;
        const reminder = this.claim();
        if (!reminder) break;
        const task = this.db.select().from(checkTasks).where(eq(checkTasks.id, reminder.taskId)).get();
        if (!task || task.status === 'completed') {
          this.db.update(taskReminders).set({ status: 'skipped', leaseUntil: null }).where(and(eq(taskReminders.taskId, reminder.taskId), eq(taskReminders.status, 'sending'))).run();
          continue;
        }
        try {
          await this.sendCard(config, buildTaskCard(task, reminder.feishuUserId, config.publicUrl));
          this.db.update(taskReminders).set({ status: 'sent', sentAt: new Date().toISOString(), leaseUntil: null, lastError: null }).where(and(eq(taskReminders.taskId, reminder.taskId), eq(taskReminders.status, 'sending'))).run();
        } catch (error) {
          const attempts = reminder.attempts;
          const category = error instanceof Error && error.message === 'INVALID_FEISHU_USER_ID' ? 'INVALID_FEISHU_USER_ID' : error instanceof Error && /^HTTP_\d{3}$/.test(error.message) ? error.message : error instanceof Error && error.message === 'FEISHU_BUSINESS_ERROR' ? 'FEISHU_BUSINESS_ERROR' : 'NETWORK_OR_RESPONSE_ERROR';
          this.db.update(taskReminders).set({
            status: category === 'INVALID_FEISHU_USER_ID' || attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
            nextAttemptAt: new Date(Date.now() + Math.min(60_000 * 2 ** (attempts - 1), 3_600_000)).toISOString(),
            leaseUntil: null, lastError: category,
          }).where(and(eq(taskReminders.taskId, reminder.taskId), eq(taskReminders.status, 'sending'))).run();
          this.logger.warn(`任务提醒 ${reminder.taskId} 第 ${attempts} 次发送失败：${category}`);
        }
      }
    } catch (error) {
      this.logger.error('任务提醒队列处理异常', error instanceof Error ? error.message : 'unknown');
    } finally { this.draining = false; }
  }

  async drainAdminAlerts(): Promise<void> {
    if (!this.enabled || this.drainingAdmins) return;
    this.drainingAdmins = true;
    try {
      for (let index = 0; index < BATCH_SIZE; index++) {
        const config = this.config;
        if (!config) break;
        const alert = this.claimAdminAlert();
        if (!alert) break;
        const task = this.db.select().from(checkTasks).where(eq(checkTasks.id, alert.taskId)).get();
        const currentOrders = alert.eventType === 'abnormal' && alert.items.length
          ? this.db.select({ id: exceptionOrders.id, status: exceptionOrders.status }).from(exceptionOrders)
            .where(inArray(exceptionOrders.id, alert.items.map((item) => item.id))).all()
          : [];
        const open = new Set(currentOrders.filter((order) => order.status === 'open').map((order) => order.id));
        const remaining = alert.items.filter((item) => open.has(item.id));
        if (!task || (alert.eventType === 'overdue' ? task.status !== 'overdue' : remaining.length === 0)) {
          this.db.update(adminAlerts).set({ status: 'skipped', leaseUntil: null })
            .where(and(eq(adminAlerts.id, alert.id), eq(adminAlerts.status, 'sending'))).run();
          continue;
        }
        try {
          await this.sendCard(config, buildAdminCard(alert.eventType, task, alert.recipients, remaining, config.publicUrl));
          this.db.update(adminAlerts).set({ status: 'sent', sentAt: new Date().toISOString(), leaseUntil: null, lastError: null })
            .where(and(eq(adminAlerts.id, alert.id), eq(adminAlerts.status, 'sending'))).run();
        } catch (error) {
          const category = error instanceof Error && error.message === 'INVALID_ADMIN_RECIPIENT' ? 'INVALID_ADMIN_RECIPIENT'
            : error instanceof Error && /^HTTP_\d{3}$/.test(error.message) ? error.message
              : error instanceof Error && error.message === 'FEISHU_BUSINESS_ERROR' ? 'FEISHU_BUSINESS_ERROR' : 'NETWORK_OR_RESPONSE_ERROR';
          this.db.update(adminAlerts).set({
            status: category === 'INVALID_ADMIN_RECIPIENT' || alert.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
            nextAttemptAt: new Date(Date.now() + 60_000).toISOString(), leaseUntil: null, lastError: category,
          }).where(and(eq(adminAlerts.id, alert.id), eq(adminAlerts.status, 'sending'))).run();
          this.logger.warn(`管理员提醒 ${alert.id} 第 ${alert.attempts} 次发送失败：${category}`);
        }
      }
    } catch (error) {
      this.logger.error('管理员提醒队列处理异常', error instanceof Error ? error.message : 'unknown');
    } finally {
      this.drainingAdmins = false;
      this.scheduleAdminRetry();
    }
  }

  private claimAdminAlert(): typeof adminAlerts.$inferSelect | undefined {
    const now = new Date().toISOString();
    return this.db.transaction((tx) => {
      tx.update(adminAlerts).set({ status: 'failed', leaseUntil: null, lastError: 'ATTEMPTS_EXHAUSTED' }).where(and(
        or(and(eq(adminAlerts.status, 'pending'), lte(adminAlerts.nextAttemptAt, now)),
          and(eq(adminAlerts.status, 'sending'), lte(adminAlerts.leaseUntil, now))),
        gte(adminAlerts.attempts, MAX_ATTEMPTS),
      )).run();
      const row = tx.select().from(adminAlerts).where(or(
        and(eq(adminAlerts.status, 'pending'), lte(adminAlerts.nextAttemptAt, now)),
        and(eq(adminAlerts.status, 'sending'), lte(adminAlerts.leaseUntil, now)),
      )).orderBy(adminAlerts.nextAttemptAt).limit(1).get();
      if (!row) return undefined;
      return tx.update(adminAlerts).set({ status: 'sending', attempts: row.attempts + 1, leaseUntil: new Date(Date.now() + LEASE_MS).toISOString() })
        .where(and(eq(adminAlerts.id, row.id), eq(adminAlerts.status, row.status))).returning().get();
    }, { behavior: 'immediate' });
  }

  private claim(): typeof taskReminders.$inferSelect | undefined {
    const now = new Date().toISOString();
    return this.db.transaction((tx) => {
      tx.update(taskReminders).set({ status: 'failed', leaseUntil: null, lastError: 'ATTEMPTS_EXHAUSTED' }).where(and(
        or(
          and(eq(taskReminders.status, 'pending'), lte(taskReminders.nextAttemptAt, now)),
          and(eq(taskReminders.status, 'sending'), lte(taskReminders.leaseUntil, now)),
        ),
        gte(taskReminders.attempts, MAX_ATTEMPTS),
      )).run();
      const row = tx.select().from(taskReminders).where(or(
        and(eq(taskReminders.status, 'pending'), lte(taskReminders.nextAttemptAt, now)),
        and(eq(taskReminders.status, 'sending'), lte(taskReminders.leaseUntil, now)),
      )).orderBy(taskReminders.nextAttemptAt).limit(1).get();
      if (!row) return undefined;
      return tx.update(taskReminders).set({ status: 'sending', attempts: row.attempts + 1, leaseUntil: new Date(Date.now() + LEASE_MS).toISOString() }).where(and(eq(taskReminders.taskId, row.taskId), eq(taskReminders.status, row.status))).returning().get();
    }, { behavior: 'immediate' });
  }
}
