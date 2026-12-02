import {
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import { and, desc, eq, inArray, notInArray } from 'drizzle-orm';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { checkPlans, checkTemplates, rooms, users } from '@server/database/schema';
import { LEGACY_SHARED_ACCOUNT_IDS } from '../auth/bootstrap-admin';
import { isValidCronExpression } from '@shared/cron';
import type {
  CheckPlan,
  CreatePlanRequest,
  UpdatePlanRequest,
} from '@shared/api.interface';

type PlanRow = typeof checkPlans.$inferSelect;

@Injectable()
export class CheckPlansService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  private planRoomIds(row: PlanRow): string[] {
    return (row.roomIds as string[]).filter(
      (id: string) => typeof id === 'string' && id.length > 0,
    );
  }

  private validateCron(expression: string): void {
    if (!isValidCronExpression(expression)) {
      throw new LocalizedHttpException('errors.invalidCron', {}, HttpStatus.BAD_REQUEST);
    }
  }

  private activeAssignee(id: string): Pick<typeof users.$inferSelect, 'id' | 'name' | 'nameTh'> {
    const assignee = this.db
      .select({ id: users.id, name: users.name, nameTh: users.nameTh })
      .from(users)
      .where(and(
        eq(users.id, id),
        eq(users.enabled, true),
        notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS),
      ))
      .get();
    if (!assignee) {
      throw new LocalizedHttpException('errors.assigneeUnavailable', {}, HttpStatus.BAD_REQUEST);
    }
    return assignee;
  }

  private toPlanRow(
    row: PlanRow,
    roomNames: string[],
    roomNamesTh: (string | null)[],
    templateName: string,
    templateNameTh: string | null,
  ): CheckPlan {
    return {
      id: row.id,
      name: row.name,
      nameTh: row.nameTh,
      roomIds: this.planRoomIds(row),
      roomNames,
      roomNamesTh,
      templateId: row.templateId,
      templateName,
      templateNameTh,
      cronExpression: row.cronExpression,
      executorId: row.executorId,
      executorName: row.executorName,
      executorNameTh: row.executorNameTh,
      deadlineHours: row.deadlineHours,
      enabled: row.enabled,
      createdAt: row.createdAt,
    };
  }

  private async buildPlan(row: PlanRow): Promise<CheckPlan> {
    const roomIds = this.planRoomIds(row);
    const roomRows = await this.db
      .select({ id: rooms.id, name: rooms.name, nameTh: rooms.nameTh })
      .from(rooms)
      .where(inArray(rooms.id, roomIds));
    const templateRows = await this.db
      .select({ name: checkTemplates.name, nameTh: checkTemplates.nameTh })
      .from(checkTemplates)
      .where(eq(checkTemplates.id, row.templateId));
    const roomNameById = new Map<string, string>(
      roomRows.map((r: { id: string; name: string; nameTh: string | null }) => [r.id, r.name]),
    );
    const roomNames = roomIds.filter((id: string) => roomNameById.has(id)).map((id: string) => roomNameById.get(id) ?? '');
    const roomNameThById = new Map<string, string | null>(roomRows.map((r: { id: string; name: string; nameTh: string | null }) => [r.id, r.nameTh]));
    const roomNamesTh = roomIds.filter((id: string) => roomNameById.has(id)).map((id: string) => roomNameThById.get(id) ?? null);
    return this.toPlanRow(row, roomNames, roomNamesTh, templateRows[0]?.name ?? '', templateRows[0]?.nameTh ?? null);
  }

  async list(): Promise<CheckPlan[]> {
    const rows: PlanRow[] = await this.db
      .select()
      .from(checkPlans)
      .orderBy(desc(checkPlans.createdAt));
    if (rows.length === 0) return [];
    const roomIds: string[] = [
      ...new Set(rows.flatMap((row: PlanRow) => this.planRoomIds(row))),
    ];
    const templateIds: string[] = [
      ...new Set(rows.map((row: PlanRow) => row.templateId)),
    ];
    const roomRows =
      roomIds.length > 0
        ? await this.db
            .select({ id: rooms.id, name: rooms.name, nameTh: rooms.nameTh })
            .from(rooms)
            .where(inArray(rooms.id, roomIds))
        : [];
    const templateRows = await this.db
      .select({ id: checkTemplates.id, name: checkTemplates.name, nameTh: checkTemplates.nameTh })
      .from(checkTemplates)
      .where(inArray(checkTemplates.id, templateIds));
    const roomNameById = new Map<string, string>(
      roomRows.map((r: { id: string; name: string }) => [r.id, r.name]),
    );
    const templateNameById = new Map<string, string>(
      templateRows.map((r: { id: string; name: string; nameTh: string | null }) => [r.id, r.name]),
    );
    return rows.map((row: PlanRow): CheckPlan => {
      const ids = this.planRoomIds(row).filter((id: string) => roomNameById.has(id));
      return this.toPlanRow(row, ids.map((id: string) => roomNameById.get(id) ?? ''), ids.map((id: string) => roomRows.find((room) => room.id === id)?.nameTh ?? null), templateNameById.get(row.templateId) ?? '', templateRows.find((template) => template.id === row.templateId)?.nameTh ?? null);
    });
  }

  async create(dto: CreatePlanRequest): Promise<CheckPlan> {
    this.validateCron(dto.cronExpression);
    const assignee = this.activeAssignee(dto.executorId);
    const values: typeof checkPlans.$inferInsert = {
      name: dto.name,
      nameTh: dto.nameTh ?? null,
      roomIds: dto.roomIds,
      templateId: dto.templateId,
      executorId: assignee.id,
      executorName: assignee.name,
      executorNameTh: assignee.nameTh,
      cronExpression: dto.cronExpression.trim(),
      deadlineHours: dto.deadlineHours,
      enabled: dto.enabled ?? true,
    };
    const rows: PlanRow[] = await this.db
      .insert(checkPlans)
      .values(values)
      .returning();
    return this.buildPlan(rows[0]);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdatePlanRequest,
  ): Promise<CheckPlan> {
    const current = this.db.select().from(checkPlans).where(eq(checkPlans.id, id)).get();
    if (!current) throw new LocalizedHttpException('errors.planNotFound', {}, HttpStatus.NOT_FOUND);
    const patch: Partial<typeof checkPlans.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.nameTh !== undefined) patch.nameTh = dto.nameTh;
    if (dto.roomIds !== undefined) {
      if (dto.roomIds.length === 0) {
        throw new LocalizedHttpException('errors.roomsRequired', {}, HttpStatus.BAD_REQUEST);
      }
      patch.roomIds = dto.roomIds;
    }
    if (dto.templateId !== undefined) patch.templateId = dto.templateId;
    if (dto.cronExpression !== undefined) {
      this.validateCron(dto.cronExpression);
      patch.cronExpression = dto.cronExpression.trim();
    }
    if (dto.executorId !== undefined || dto.enabled === true) {
      const assignee = this.activeAssignee(dto.executorId ?? current.executorId);
      patch.executorId = assignee.id;
      patch.executorName = assignee.name;
      patch.executorNameTh = assignee.nameTh;
    }
    if (dto.deadlineHours !== undefined) {
      patch.deadlineHours = dto.deadlineHours;
    }
    if (dto.enabled !== undefined) patch.enabled = dto.enabled;
    if (Object.keys(patch).length === 0) {
      throw new LocalizedHttpException('errors.noUpdateFields', {}, HttpStatus.BAD_REQUEST);
    }
    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = userId;
    const rows: PlanRow[] = await this.db
      .update(checkPlans)
      .set(patch)
      .where(eq(checkPlans.id, id))
      .returning();
    if (rows.length === 0) throw new LocalizedHttpException('errors.planNotFound', {}, HttpStatus.NOT_FOUND);
    return this.buildPlan(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const rows = await this.db
      .delete(checkPlans)
      .where(eq(checkPlans.id, id))
      .returning({ id: checkPlans.id });
    if (rows.length === 0) throw new LocalizedHttpException('errors.planNotFound', {}, HttpStatus.NOT_FOUND);
  }
}
