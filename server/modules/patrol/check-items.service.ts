import {
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import { Inject } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { checkItems } from '@server/database/schema';
import type {
  CheckItemDef,
  CreateCheckItemRequest,
  UpdateCheckItemRequest,
} from '@shared/api.interface';

type ItemRow = typeof checkItems.$inferSelect;

@Injectable()
export class CheckItemsService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  private toDef(row: ItemRow): CheckItemDef {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      nameTh: row.nameTh,
      category: row.category,
      categoryTh: row.categoryTh,
      standard: row.standard,
      standardTh: row.standardTh,
      method: row.method,
      methodTh: row.methodTh,
      resultType: row.resultType as CheckItemDef['resultType'],
      unit: row.unit,
      minValue: row.minValue,
      maxValue: row.maxValue,
      required: row.required,
      photoMode: row.photoMode as CheckItemDef['photoMode'],
      photoCount: row.photoCount,
      exceptionLevel: row.exceptionLevel as CheckItemDef['exceptionLevel'],
      sort: row.sort,
      enabled: row.enabled,
    };
  }

  async list(): Promise<CheckItemDef[]> {
    const rows: ItemRow[] = await this.db
      .select()
      .from(checkItems)
      .orderBy(asc(checkItems.sort));
    return rows.map((row: ItemRow) => this.toDef(row));
  }

  async create(dto: CreateCheckItemRequest): Promise<CheckItemDef> {
    const values: typeof checkItems.$inferInsert = {
      code: dto.code,
      name: dto.name,
      nameTh: dto.nameTh,
      category: dto.category,
      categoryTh: dto.categoryTh ?? null,
      standard: dto.standard ?? null,
      standardTh: dto.standardTh ?? null,
      method: dto.method ?? null,
      methodTh: dto.methodTh ?? null,
      resultType: dto.resultType,
      unit: dto.unit ?? null,
      minValue: dto.minValue ?? null,
      maxValue: dto.maxValue ?? null,
      required: dto.required,
      photoMode: dto.photoMode,
      photoCount: dto.photoCount,
      exceptionLevel: dto.exceptionLevel,
      sort: dto.sort,
      enabled: dto.enabled ?? true,
    };
    const rows: ItemRow[] = await this.db
      .insert(checkItems)
      .values(values)
      .returning();
    return this.toDef(rows[0]);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateCheckItemRequest,
  ): Promise<CheckItemDef> {
    const patch: Partial<typeof checkItems.$inferInsert> = {};
    if (dto.code !== undefined) patch.code = dto.code;
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.nameTh !== undefined) patch.nameTh = dto.nameTh;
    if (dto.category !== undefined) patch.category = dto.category;
    if (dto.categoryTh !== undefined) patch.categoryTh = dto.categoryTh;
    if (dto.standard !== undefined) patch.standard = dto.standard;
    if (dto.standardTh !== undefined) patch.standardTh = dto.standardTh;
    if (dto.method !== undefined) patch.method = dto.method;
    if (dto.methodTh !== undefined) patch.methodTh = dto.methodTh;
    if (dto.resultType !== undefined) patch.resultType = dto.resultType;
    if (dto.unit !== undefined) patch.unit = dto.unit;
    if (dto.minValue !== undefined) patch.minValue = dto.minValue;
    if (dto.maxValue !== undefined) patch.maxValue = dto.maxValue;
    if (dto.required !== undefined) patch.required = dto.required;
    if (dto.photoMode !== undefined) patch.photoMode = dto.photoMode;
    if (dto.photoCount !== undefined) patch.photoCount = dto.photoCount;
    if (dto.exceptionLevel !== undefined) {
      patch.exceptionLevel = dto.exceptionLevel;
    }
    if (dto.sort !== undefined) patch.sort = dto.sort;
    if (dto.enabled !== undefined) patch.enabled = dto.enabled;
    if (Object.keys(patch).length === 0) {
      throw new LocalizedHttpException('errors.noUpdateFields', {}, HttpStatus.BAD_REQUEST);
    }
    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = userId;
    const rows: ItemRow[] = await this.db
      .update(checkItems)
      .set(patch)
      .where(eq(checkItems.id, id))
      .returning();
    if (rows.length === 0) throw new LocalizedHttpException('errors.itemNotFound', {}, HttpStatus.NOT_FOUND);
    return this.toDef(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const rows = await this.db
      .delete(checkItems)
      .where(eq(checkItems.id, id))
      .returning({ id: checkItems.id });
    if (rows.length === 0) throw new LocalizedHttpException('errors.itemNotFound', {}, HttpStatus.NOT_FOUND);
  }
}
