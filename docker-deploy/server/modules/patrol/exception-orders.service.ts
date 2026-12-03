import {
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, isNull, notInArray, or } from 'drizzle-orm';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { assignmentEvents, exceptionOrders, users } from '@server/database/schema';
import { LEGACY_SHARED_ACCOUNT_IDS } from '../auth/bootstrap-admin';
import type { LocalUser } from '../auth/auth.service';
import type {
  ExceptionListResponse,
  ExceptionOrder,
  HandleExceptionRequest,
} from '@shared/api.interface';

type ExceptionRow = typeof exceptionOrders.$inferSelect;
type ExceptionActor = Pick<LocalUser, 'id' | 'role'>;

@Injectable()
export class ExceptionOrdersService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  private toOrder(row: ExceptionRow): ExceptionOrder {
    return {
      id: row.id,
      orderNo: row.orderNo,
      taskId: row.taskId,
      taskNo: row.taskNo,
      roomName: row.roomName,
      roomNameTh: row.roomNameTh,
      itemName: row.itemName,
      itemNameTh: row.itemNameTh,
      level:
        row.level === 'important' || row.level === 'urgent'
          ? row.level
          : 'normal',
      description: row.description,
      photos: row.photos as string[],
      reporterId: row.reporterId,
      reporterName: row.reporterName,
      reporterNameTh: row.reporterNameTh,
      handlerId: row.handlerId,
      handlerName: row.handlerName,
      handlerNameTh: row.handlerNameTh,
      handleNote: row.handleNote,
      handlePhotos: row.handlePhotos as string[],
      status:
        row.status === 'processing' ||
        row.status === 'checking' ||
        row.status === 'closed'
          ? row.status
          : 'open',
      acceptorId: row.acceptorId,
      acceptorName: row.acceptorName,
      acceptorNameTh: row.acceptorNameTh,
      acceptNote: row.acceptNote,
      closedAt: row.closedAt ? row.closedAt : null,
      createdAt: row.createdAt,
    };
  }

  async list(status: string | undefined, actor: ExceptionActor): Promise<ExceptionListResponse> {
    if (
      status !== undefined &&
      status !== 'open' &&
      status !== 'processing' &&
      status !== 'checking' &&
      status !== 'closed'
    ) {
      throw new LocalizedHttpException('errors.invalidExceptionStatus', {}, HttpStatus.BAD_REQUEST);
    }
    const visibility = actor.role === 'admin' ? undefined : or(
      eq(exceptionOrders.reporterId, actor.id),
      eq(exceptionOrders.handlerId, actor.id),
    );
    const rows: ExceptionRow[] = await this.db
      .select()
      .from(exceptionOrders)
      .where(status ? and(visibility, eq(exceptionOrders.status, status)) : visibility)
      .orderBy(desc(exceptionOrders.createdAt));
    return { items: rows.map((row: ExceptionRow) => this.toOrder(row)) };
  }

  async getById(id: string, actor: ExceptionActor): Promise<ExceptionOrder> {
    const rows: ExceptionRow[] = await this.db
      .select()
      .from(exceptionOrders)
      .where(eq(exceptionOrders.id, id));
    if (rows.length === 0) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
    if (actor.role !== 'admin' && rows[0].reporterId !== actor.id && rows[0].handlerId !== actor.id) {
      throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
    }
    return this.toOrder(rows[0]);
  }

  private async requireStatus(
    id: string,
    expected: string,
    error: LocalizedHttpException,
  ): Promise<void> {
    const rows: { status: string }[] = await this.db
      .select({ status: exceptionOrders.status })
      .from(exceptionOrders)
      .where(eq(exceptionOrders.id, id));
    if (rows.length === 0) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
    if (rows[0].status !== expected) throw error;
  }

  private activeHandler(handlerId: string) {
    const handler = this.db.select({ id: users.id, name: users.name, nameTh: users.nameTh })
      .from(users)
      .where(and(
        eq(users.id, handlerId),
        eq(users.enabled, true),
        notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS),
      ))
      .get();
    if (!handler) throw new LocalizedHttpException('errors.exceptionHandlerUnavailable', {}, HttpStatus.BAD_REQUEST);
    return handler;
  }

  dispatch(id: string, actorUserId: string, handlerId: string): ExceptionOrder {
    const updated = this.db.transaction((tx) => {
      const current = tx.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get();
      if (!current) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
      if (current.status !== 'open') throw new LocalizedHttpException('errors.exceptionNotOpen', {}, HttpStatus.CONFLICT);
      const handler = this.activeHandler(handlerId);
      const row = tx.update(exceptionOrders).set({
        status: 'processing',
        handlerId: handler.id,
        handlerName: handler.name,
        handlerNameTh: handler.nameTh,
        updatedAt: new Date().toISOString(),
        updatedBy: actorUserId,
      }).where(and(eq(exceptionOrders.id, id), eq(exceptionOrders.status, 'open'))).returning().get();
      if (!row) throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
      tx.insert(assignmentEvents).values({
        entityType: 'exception', entityId: id, fromUserId: current.handlerId,
        toUserId: handler.id, actorUserId,
      }).run();
      return row;
    });
    return this.toOrder(updated);
  }

  reassign(id: string, actorUserId: string, handlerId: string): ExceptionOrder {
    const updated = this.db.transaction((tx) => {
      const current = tx.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get();
      if (!current) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
      if (current.status !== 'processing') throw new LocalizedHttpException('errors.exceptionNotReassignable', {}, HttpStatus.CONFLICT);
      const handler = this.activeHandler(handlerId);
      if (current.handlerId === handler.id) return current;
      const row = tx.update(exceptionOrders).set({
        handlerId: handler.id,
        handlerName: handler.name,
        handlerNameTh: handler.nameTh,
        updatedAt: new Date().toISOString(),
        updatedBy: actorUserId,
      }).where(and(
        eq(exceptionOrders.id, id),
        eq(exceptionOrders.status, 'processing'),
        current.handlerId === null ? isNull(exceptionOrders.handlerId) : eq(exceptionOrders.handlerId, current.handlerId),
      )).returning().get();
      if (!row) throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
      tx.insert(assignmentEvents).values({
        entityType: 'exception', entityId: id, fromUserId: current.handlerId,
        toUserId: handler.id, actorUserId,
      }).run();
      return row;
    });
    return this.toOrder(updated);
  }

  handle(id: string, userId: string, dto: HandleExceptionRequest): ExceptionOrder {
    const current = this.db.select({ handlerId: exceptionOrders.handlerId, status: exceptionOrders.status })
      .from(exceptionOrders).where(eq(exceptionOrders.id, id)).get();
    if (!current) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
    if (current.handlerId !== userId) throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
    if (current.status !== 'processing') throw new LocalizedHttpException('errors.exceptionNotProcessing', {}, HttpStatus.CONFLICT);
    const updated = this.db.update(exceptionOrders).set({
      status: 'checking',
      handleNote: dto.handleNote,
      handlePhotos: dto.handlePhotos,
      updatedAt: new Date().toISOString(),
      updatedBy: userId,
    }).where(and(
      eq(exceptionOrders.id, id), eq(exceptionOrders.status, 'processing'), eq(exceptionOrders.handlerId, userId),
    )).returning().get();
    if (!updated) {
      const latest = this.db.select({ handlerId: exceptionOrders.handlerId }).from(exceptionOrders).where(eq(exceptionOrders.id, id)).get();
      if (latest?.handlerId !== userId) throw new LocalizedHttpException('errors.forbidden', {}, HttpStatus.FORBIDDEN);
      throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
    }
    return this.toOrder(updated);
  }

  async accept(
    id: string,
    userId: string,
    userName: string,
    userNameTh: string | null | undefined,
    dto: { accepted: boolean; acceptNote?: string },
  ): Promise<ExceptionOrder> {
    await this.requireStatus(
      id,
      'checking',
      new LocalizedHttpException('errors.exceptionNotChecking', {}, HttpStatus.CONFLICT),
    );
    const patch: Partial<typeof exceptionOrders.$inferInsert> = {
      status: dto.accepted ? 'closed' : 'processing',
      acceptorId: userId,
      acceptorName: userName,
      acceptorNameTh: userNameTh ?? null,
      acceptNote: dto.acceptNote ?? null,
      updatedAt: new Date().toISOString(),
      updatedBy: userId,
    };
    if (dto.accepted) {
      patch.closedAt = new Date().toISOString();
    }
    const updated = await this.db
      .update(exceptionOrders)
      .set(patch)
      .where(
        and(
          eq(exceptionOrders.id, id),
          eq(exceptionOrders.status, 'checking'),
        ),
      )
      .returning({ id: exceptionOrders.id });
    if (updated.length === 0) {
      throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
    }
    return this.getById(id, { id: userId, role: 'admin' });
  }
}
