import {
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { exceptionOrders } from '@server/database/schema';
import type {
  DispatchExceptionRequest,
  ExceptionListResponse,
  ExceptionOrder,
  HandleExceptionRequest,
} from '@shared/api.interface';

type ExceptionRow = typeof exceptionOrders.$inferSelect;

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

  async list(status?: string): Promise<ExceptionListResponse> {
    if (
      status !== undefined &&
      status !== 'open' &&
      status !== 'processing' &&
      status !== 'checking' &&
      status !== 'closed'
    ) {
      throw new LocalizedHttpException('errors.invalidExceptionStatus', {}, HttpStatus.BAD_REQUEST);
    }
    const rows: ExceptionRow[] = status
      ? await this.db
          .select()
          .from(exceptionOrders)
          .where(eq(exceptionOrders.status, status))
          .orderBy(desc(exceptionOrders.createdAt))
      : await this.db
          .select()
          .from(exceptionOrders)
          .orderBy(desc(exceptionOrders.createdAt));
    return { items: rows.map((row: ExceptionRow) => this.toOrder(row)) };
  }

  async getById(id: string): Promise<ExceptionOrder> {
    const rows: ExceptionRow[] = await this.db
      .select()
      .from(exceptionOrders)
      .where(eq(exceptionOrders.id, id));
    if (rows.length === 0) throw new LocalizedHttpException('errors.exceptionNotFound', {}, HttpStatus.NOT_FOUND);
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

  async dispatch(
    id: string,
    userId: string,
    userName: string,
    dto: DispatchExceptionRequest,
  ): Promise<ExceptionOrder> {
    await this.requireStatus(
      id,
      'open',
      new LocalizedHttpException('errors.exceptionNotOpen', {}, HttpStatus.CONFLICT),
    );
    const updated = await this.db
      .update(exceptionOrders)
      .set({
        status: 'processing',
        handlerId: dto.handlerId,
        handlerName: dto.handlerName,
        handlerNameTh: dto.handlerNameTh ?? null,
        updatedAt: new Date().toISOString(),
        updatedBy: userId,
      })
      .where(
        and(eq(exceptionOrders.id, id), eq(exceptionOrders.status, 'open')),
      )
      .returning({ id: exceptionOrders.id });
    if (updated.length === 0) {
      throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
    }
    return this.getById(id);
  }

  async handle(
    id: string,
    userId: string,
    dto: HandleExceptionRequest,
  ): Promise<ExceptionOrder> {
    await this.requireStatus(
      id,
      'processing',
      new LocalizedHttpException('errors.exceptionNotProcessing', {}, HttpStatus.CONFLICT),
    );
    const updated = await this.db
      .update(exceptionOrders)
      .set({
        status: 'checking',
        handleNote: dto.handleNote,
        handlePhotos: dto.handlePhotos,
        updatedAt: new Date().toISOString(),
        updatedBy: userId,
      })
      .where(
        and(
          eq(exceptionOrders.id, id),
          eq(exceptionOrders.status, 'processing'),
        ),
      )
      .returning({ id: exceptionOrders.id });
    if (updated.length === 0) {
      throw new LocalizedHttpException('errors.exceptionStateChanged', {}, HttpStatus.CONFLICT);
    }
    return this.getById(id);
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
    return this.getById(id);
  }
}
