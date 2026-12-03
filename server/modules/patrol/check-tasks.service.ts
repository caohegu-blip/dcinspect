import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, lt, notInArray } from 'drizzle-orm';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import type { SQL } from 'drizzle-orm';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import {
  adminAlerts,
  assignmentEvents,
  checkItems,
  checkPlans,
  checkTasks,
  checkTemplates,
  exceptionOrders,
  rooms,
  taskReminders,
  users,
} from '@server/database/schema';
import type {
  CheckTask,
  GenerateTasksResponse,
  SubmitTaskRequest,
  TaskCheckItem,
  TaskListQuery,
  TaskListResponse,
  TaskStatus,
} from '@shared/api.interface';
import {
  compactTimestamp,
  randomSuffix,
  bangkokNow,
} from './patrol-time';
import type { SupportedLocale } from '@shared/locale';
import { localizedField } from '@shared/localized-field';
import type { Dayjs } from 'dayjs';
import type { LocalUser } from '../auth/auth.service';
import { LEGACY_SHARED_ACCOUNT_IDS } from '../auth/bootstrap-admin';
import { FeishuTaskReminderService } from './task-reminders.service';

type TaskActor = Pick<LocalUser, 'id' | 'name' | 'nameTh' | 'role'>;
type TaskRow = typeof checkTasks.$inferSelect;
type PlanRow = typeof checkPlans.$inferSelect;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const bangkokDayStart = (dateStr: string): string =>
  new Date(`${dateStr}T00:00:00+07:00`).toISOString();

@Injectable()
export class CheckTasksService {
  private readonly logger = new Logger(CheckTasksService.name);

  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
    @Optional() private readonly reminders?: FeishuTaskReminderService,
  ) {}

  private toTask(row: TaskRow): CheckTask {
    return {
      id: row.id,
      taskNo: row.taskNo,
      planId: row.planId,
      planName: row.planName,
      planNameTh: row.planNameTh,
      roomId: row.roomId,
      roomName: row.roomName,
      roomNameTh: row.roomNameTh,
      frequency: row.frequency,
      executorId: row.executorId,
      executorName: row.executorName,
      executorNameTh: row.executorNameTh,
      plannedDate: row.plannedDate,
      deadline: row.deadline,
      status:
        row.status === 'completed' || row.status === 'overdue'
          ? row.status
          : 'pending',
      items: row.items,
      submittedAt: row.submittedAt ? row.submittedAt : null,
      createdAt: row.createdAt,
    };
  }

  async list(query: TaskListQuery, actor: TaskActor): Promise<TaskListResponse> {
    let taskStatus: TaskStatus | undefined;
    if (query.status !== undefined) {
      if (
        query.status !== 'pending' &&
        query.status !== 'completed' &&
        query.status !== 'overdue'
      ) {
        throw new LocalizedHttpException('errors.invalidTaskStatus', {}, HttpStatus.BAD_REQUEST);
      }
      taskStatus = query.status;
    }
    if (query.roomId !== undefined && !UUID_RE.test(query.roomId)) {
      throw new LocalizedHttpException('errors.invalidRoomFilter', {}, HttpStatus.BAD_REQUEST);
    }

    const conditions: SQL[] = [];
    if (actor.role !== 'admin') {
      conditions.push(eq(checkTasks.executorId, actor.id));
    }
    if (taskStatus) {
      conditions.push(eq(checkTasks.status, taskStatus));
    }
    if (query.roomId) {
      conditions.push(eq(checkTasks.roomId, query.roomId));
    }
    if (query.submittedFrom !== undefined) {
      if (!DATE_RE.test(query.submittedFrom)) {
        throw new LocalizedHttpException('errors.invalidStartDate', {}, HttpStatus.BAD_REQUEST);
      }
      conditions.push(
        gte(checkTasks.submittedAt, bangkokDayStart(query.submittedFrom)),
      );
    }
    if (query.submittedTo !== undefined) {
      if (!DATE_RE.test(query.submittedTo)) {
        throw new LocalizedHttpException('errors.invalidEndDate', {}, HttpStatus.BAD_REQUEST);
      }
      conditions.push(
        lt(
          checkTasks.submittedAt,
          new Date(new Date(bangkokDayStart(query.submittedTo)).getTime() + DAY_MS).toISOString(),
        ),
      );
    }

    const page = Math.max(Math.trunc(query.page ?? 1) || 1, 1);
    const pageSize = Math.min(
      Math.max(Math.trunc(query.pageSize ?? 10) || 10, 1),
      50,
    );
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const countRows: { count: number }[] = await this.db
      .select({ count: count() })
      .from(checkTasks)
      .where(where);
    const rows: TaskRow[] = await this.db
      .select()
      .from(checkTasks)
      .where(where)
      .orderBy(desc(checkTasks.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    return {
      items: rows.map((row: TaskRow) => this.toTask(row)),
      total: countRows[0]?.count ?? 0,
      page,
      pageSize,
    };
  }

  async getById(id: string, actor: TaskActor): Promise<CheckTask> {
    const conditions = [eq(checkTasks.id, id)];
    if (actor.role !== 'admin') {
      conditions.push(eq(checkTasks.executorId, actor.id));
    }
    const rows: TaskRow[] = await this.db
      .select()
      .from(checkTasks)
      .where(and(...conditions));
    if (rows.length === 0) throw new LocalizedHttpException('errors.taskNotFound', {}, HttpStatus.NOT_FOUND);
    return this.toTask(rows[0]);
  }

  private activeAssignee(id: string): Pick<typeof users.$inferSelect, 'id' | 'name' | 'nameTh'> | undefined {
    return this.db
      .select({ id: users.id, name: users.name, nameTh: users.nameTh })
      .from(users)
      .where(and(
        eq(users.id, id),
        eq(users.enabled, true),
        notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS),
      ))
      .get();
  }

  private planGenerationSnapshotMatches(current: PlanRow, snapshot: PlanRow): boolean {
    return current.enabled
      && current.updatedAt === snapshot.updatedAt
      && current.name === snapshot.name
      && current.nameTh === snapshot.nameTh
      && current.templateId === snapshot.templateId
      && current.executorId === snapshot.executorId
      && current.executorName === snapshot.executorName
      && current.executorNameTh === snapshot.executorNameTh
      && current.deadlineHours === snapshot.deadlineHours
      && current.cronExpression === snapshot.cronExpression
      && JSON.stringify(current.roomIds) === JSON.stringify(snapshot.roomIds);
  }

  async listEnabledPlans(): Promise<PlanRow[]> {
    return this.db.select().from(checkPlans).where(eq(checkPlans.enabled, true));
  }

  async generateForPlan(planId: string, fireTime?: Dayjs): Promise<number> {
    const plan = this.db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get();
    if (!plan) throw new LocalizedHttpException('errors.planNotFound', {}, HttpStatus.NOT_FOUND);
    if (!plan.enabled) return 0;
    if (!this.activeAssignee(plan.executorId)) {
      this.db
        .update(checkPlans)
        .set({ enabled: false, updatedAt: new Date().toISOString() })
        .where(and(eq(checkPlans.id, plan.id), eq(checkPlans.enabled, true)))
        .run();
      this.logger.warn(`计划 ${plan.id} 的执行人不可用，已暂停计划并跳过任务生成`);
      return 0;
    }
    const roomIds = (plan.roomIds as string[]).filter(
      (id: string) => typeof id === 'string' && id.length > 0,
    );
    if (roomIds.length === 0) {
      throw new LocalizedHttpException('errors.noRooms', {}, HttpStatus.BAD_REQUEST);
    }

    const fire = (fireTime ?? bangkokNow()).second(0).millisecond(0);
    /* 手动生成按天去重（每天每机房一个）；自动生成按触发时刻分钟去重 */
    const stamp = fireTime
      ? compactTimestamp(fire)
      : `M${fire.format('YYYYMMDD')}`;
    const deadline = fire.add(plan.deadlineHours, 'hour').toISOString();

    const items = await this.snapshotItems(plan.templateId);
    const roomRows = await this.db
      .select({ id: rooms.id, name: rooms.name, nameTh: rooms.nameTh })
      .from(rooms)
      .where(inArray(rooms.id, roomIds));
    const roomNameById = new Map<string, string>(
      roomRows.map((r: { id: string; name: string; nameTh: string | null }) => [r.id, r.name]),
    );
    const roomNameThById = new Map<string, string | null>(
      roomRows.map((r: { id: string; name: string; nameTh: string | null }) => [r.id, r.nameTh]),
    );
    for (const roomId of roomIds) {
      if (!roomNameById.has(roomId)) {
        this.logger.warn(`机房 ${roomId} 不存在，跳过该机房任务`);
      }
    }

    const insertValues: Array<typeof checkTasks.$inferInsert> = roomIds
      .filter((roomId: string) => roomNameById.has(roomId))
      .map(
        (roomId: string): typeof checkTasks.$inferInsert => ({
          taskNo: `T${stamp}${randomSuffix()}`,
          planId: plan.id,
          planName: plan.name,
          planNameTh: plan.nameTh,
          roomId,
          roomName: roomNameById.get(roomId) ?? null,
          roomNameTh: roomNameThById.get(roomId) ?? null,
          frequency: 'cron',
          periodKey: `${stamp}:${roomId}`,
          executorId: plan.executorId,
          executorName: plan.executorName,
          executorNameTh: plan.executorNameTh,
          plannedDate: fire.format('YYYY-MM-DD'),
          deadline,
          status: 'pending',
          items,
        }),
      );
    if (insertValues.length === 0) {
      this.logger.warn(`计划 ${plan.name} 无有效机房，未生成任务`);
      return 0;
    }

    const inserted = this.db.transaction((tx) => {
      const currentPlan = tx.select().from(checkPlans).where(eq(checkPlans.id, plan.id)).get();
      if (!currentPlan || !this.planGenerationSnapshotMatches(currentPlan, plan)) {
        return [];
      }
      const activeAssignee = tx
        .select({ id: users.id, employeeId: users.employeeId })
        .from(users)
        .where(and(
          eq(users.id, currentPlan.executorId),
          eq(users.enabled, true),
          notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS),
        ))
        .get();
      if (!activeAssignee) {
        tx.update(checkPlans)
          .set({ enabled: false, updatedAt: new Date().toISOString() })
          .where(and(eq(checkPlans.id, currentPlan.id), eq(checkPlans.enabled, true)))
          .run();
        return [];
      }
      const created = tx
        .insert(checkTasks)
        .values(insertValues)
        .onConflictDoNothing({
          target: [checkTasks.planId, checkTasks.periodKey],
        })
        .returning({ id: checkTasks.id })
        .all();
      if (this.reminders?.enabled && created.length > 0) {
        tx.insert(taskReminders).values(created.map((task) => ({
          taskId: task.id,
          feishuUserId: activeAssignee.employeeId,
          nextAttemptAt: new Date().toISOString(),
        }))).run();
      }
      return created;
    });
    if (inserted.length > 0) this.reminders?.wake();
    this.logger.log(
      `计划 ${plan.name} 周期 ${stamp} 生成任务 ${inserted.length} 个`,
    );
    return inserted.length;
  }

  async generateAll(): Promise<GenerateTasksResponse> {
    const plans = await this.listEnabledPlans();
    let created = 0;
    for (const plan of plans) {
      try {
        created += await this.generateForPlan(plan.id);
      } catch (error) {
        this.logger.error(
          `计划 ${plan.id} 生成任务失败`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return { created };
  }

  private async snapshotItems(templateId: string): Promise<TaskCheckItem[]> {
    const templateRows = await this.db
      .select({ itemIds: checkTemplates.itemIds })
      .from(checkTemplates)
      .where(eq(checkTemplates.id, templateId));
    if (templateRows.length === 0) {
      this.logger.warn(`模板 ${templateId} 不存在，任务点检项为空`);
      return [];
    }
    const itemIds = (templateRows[0].itemIds as string[]).filter(
      (itemId: string) => typeof itemId === 'string',
    );
    if (itemIds.length === 0) {
      this.logger.warn(`模板 ${templateId} 未配置点检项，任务点检项为空`);
      return [];
    }
    const itemRows = await this.db
      .select()
      .from(checkItems)
      .where(inArray(checkItems.id, itemIds))
      .orderBy(asc(checkItems.sort));
    if (itemRows.length < itemIds.length) {
      this.logger.warn(
        `模板 ${templateId} 有 ${itemIds.length - itemRows.length} 个点检项不存在`,
      );
    }
    return itemRows.map(
      (item: typeof checkItems.$inferSelect): TaskCheckItem => ({
        itemId: item.id,
        name: item.name,
        nameTh: item.nameTh ?? undefined,
        category: item.category,
        categoryTh: item.categoryTh ?? undefined,
        standard: item.standard ?? '',
        standardTh: item.standardTh ?? undefined,
        method: item.method ?? '',
        methodTh: item.methodTh ?? undefined,
        unit: item.unit ?? '',
        resultType: item.resultType,
        photoMode: item.photoMode,
        photoCount: item.photoCount,
        exceptionLevel: item.exceptionLevel,
        sort: item.sort,
        result: '',
        value: '',
        description: '',
        photos: [],
        remark: '',
      }),
    );
  }

  async markOverdueTasks(): Promise<number> {
    const updated = this.db.transaction((tx) => {
      const now = new Date().toISOString();
      const changed = tx.update(checkTasks).set({ status: 'overdue', updatedAt: now })
        .where(and(eq(checkTasks.status, 'pending'), lt(checkTasks.deadline, now)))
        .returning({ id: checkTasks.id }).all();
      if (this.reminders?.enabled && changed.length) {
        const recipients = tx.select({ employeeId: users.employeeId, name: users.name }).from(users)
          .where(and(eq(users.role, 'admin'), eq(users.enabled, true), notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS))).all();
        tx.insert(adminAlerts).values(changed.map(({ id }) => ({
          eventType: 'overdue' as const, taskId: id, recipients, nextAttemptAt: now,
        }))).onConflictDoNothing().run();
      }
      return changed;
    });
    if (updated.length) this.reminders?.wake();
    return updated.length;
  }

  async reassign(id: string, actorUserId: string, executorId: string): Promise<CheckTask> {
    const assignee = this.activeAssignee(executorId);
    if (!assignee) {
      throw new LocalizedHttpException('errors.assigneeUnavailable', {}, HttpStatus.BAD_REQUEST);
    }

    const updated = this.db.transaction((tx) => {
      const current = tx.select().from(checkTasks).where(eq(checkTasks.id, id)).get();
      if (!current) {
        throw new LocalizedHttpException('errors.taskNotFound', {}, HttpStatus.NOT_FOUND);
      }
      if (current.status !== 'pending' && current.status !== 'overdue') {
        throw new LocalizedHttpException('errors.taskNotReassignable', {}, HttpStatus.CONFLICT);
      }
      if (current.executorId === assignee.id) {
        return current;
      }
      const row = tx
        .update(checkTasks)
        .set({
          executorId: assignee.id,
          executorName: assignee.name,
          executorNameTh: assignee.nameTh,
          updatedAt: new Date().toISOString(),
          updatedBy: actorUserId,
        })
        .where(and(
          eq(checkTasks.id, id),
          eq(checkTasks.executorId, current.executorId),
          inArray(checkTasks.status, ['pending', 'overdue']),
        ))
        .returning()
        .get();
      if (!row) {
        throw new LocalizedHttpException('errors.taskNotReassignable', {}, HttpStatus.CONFLICT);
      }
      tx.insert(assignmentEvents).values({
        entityType: 'task',
        entityId: id,
        fromUserId: current.executorId,
        toUserId: assignee.id,
        actorUserId,
      }).run();
      return row;
    });

    return this.toTask(updated);
  }

  async submit(
    id: string,
    actor: TaskActor,
    dto: SubmitTaskRequest,
    language: SupportedLocale = 'zh',
  ): Promise<CheckTask> {
    const rows: TaskRow[] = await this.db
      .select()
      .from(checkTasks)
      .where(eq(checkTasks.id, id));
    if (rows.length === 0) throw new LocalizedHttpException('errors.taskNotFound', {}, HttpStatus.NOT_FOUND);
    const task = rows[0];
    if (task.executorId !== actor.id) {
      throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
    }
    if (task.status === 'completed') {
      throw new LocalizedHttpException('errors.taskSubmitted', {}, HttpStatus.CONFLICT);
    }
    const taskItems = task.items as TaskCheckItem[];
    if (
      dto.items.length !== taskItems.length ||
      new Set(dto.items.map((item) => item.itemId)).size !== taskItems.length ||
      dto.items.some((item) => !taskItems.some((snapshot) => snapshot.itemId === item.itemId))
    ) {
      throw new LocalizedHttpException('errors.snapshotMismatch', {}, HttpStatus.BAD_REQUEST);
    }
    const mergedItems = taskItems.map((snapshot) => {
      const submitted = dto.items.find((item) => item.itemId === snapshot.itemId)!;
      return {
        ...snapshot,
        result: submitted.result,
        value: submitted.value,
        description: submitted.description,
        photos: submitted.photos,
        remark: submitted.remark,
      };
    });
    this.validateSubmission(mergedItems, language);

    const now = bangkokNow();
    const abnormalItems = mergedItems.filter(
      (item: TaskCheckItem) => item.result === 'abnormal',
    );

    this.db.transaction((tx) => {
      const updated = tx
        .update(checkTasks)
        .set({
          items: mergedItems,
          status: 'completed',
          submittedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          updatedBy: actor.id,
        })
        .where(
          and(
            eq(checkTasks.id, id),
            eq(checkTasks.executorId, actor.id),
            inArray(checkTasks.status, ['pending', 'overdue']),
          ),
        )
        .returning({ id: checkTasks.id })
        .all();
      if (updated.length === 0) {
        const latest = tx.select({ status: checkTasks.status, executorId: checkTasks.executorId })
          .from(checkTasks)
          .where(eq(checkTasks.id, id))
          .get();
        if (latest?.status === 'completed') {
          throw new LocalizedHttpException('errors.taskSubmitted', {}, HttpStatus.CONFLICT);
        }
        throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
      }
      const alertItems: Array<{ id: string; name: string; level: string; description: string }> = [];
      for (const item of abnormalItems) {
        const inserted = tx.insert(exceptionOrders).values({
          orderNo: `EX${compactTimestamp(now)}${randomSuffix()}`,
          taskId: task.id,
          taskNo: task.taskNo,
          roomName: task.roomName,
          roomNameTh: task.roomNameTh,
          itemName: item.name,
          itemNameTh: item.nameTh ?? null,
          level: item.exceptionLevel || 'normal',
          description: item.description,
          photos: item.photos,
          reporterId: actor.id,
          reporterName: actor.name,
          reporterNameTh: actor.nameTh,
          status: 'open',
        }).returning({ id: exceptionOrders.id }).get();
        alertItems.push({ id: inserted.id, name: item.name.slice(0, 100), level: (item.exceptionLevel || 'normal').slice(0, 20), description: item.description.slice(0, 200) });
      }
      if (alertItems.length && this.reminders?.enabled) {
        const recipients = tx.select({ employeeId: users.employeeId, name: users.name }).from(users)
          .where(and(eq(users.role, 'admin'), eq(users.enabled, true), notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS))).all();
        tx.insert(adminAlerts).values({ eventType: 'abnormal', taskId: id, recipients, items: alertItems,
          nextAttemptAt: new Date().toISOString() }).onConflictDoNothing().run();
      }
    });
    if (abnormalItems.length) this.reminders?.wake();
    return this.getById(id, actor);
  }

  private validateSubmission(items: TaskCheckItem[], language: SupportedLocale): void {
    for (const item of items) {
      const name = localizedField(item.name, item.nameTh, language);
      if (item.photoMode === 'required') {
        if (!item.result) {
          throw new LocalizedHttpException('errors.resultRequired', { name }, HttpStatus.BAD_REQUEST);
        }
        if (!Array.isArray(item.photos) || item.photos.length === 0) {
          throw new LocalizedHttpException('errors.photoRequired', { name }, HttpStatus.BAD_REQUEST);
        }
      }
      if (item.result === 'abnormal' && !item.description) {
        throw new LocalizedHttpException('errors.abnormalDescriptionRequired', { name }, HttpStatus.BAD_REQUEST);
      }
    }
  }
}
