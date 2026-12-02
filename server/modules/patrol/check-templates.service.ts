import {
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { LocalizedHttpException } from '@server/common/interfaces/localized-exception';
import { Inject } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { checkTemplates } from '@server/database/schema';
import type {
  CheckTemplate,
  CreateTemplateRequest,
  UpdateTemplateRequest,
} from '@shared/api.interface';

type TemplateRow = typeof checkTemplates.$inferSelect;

@Injectable()
export class CheckTemplatesService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  private toTemplate(row: TemplateRow): CheckTemplate {
    return {
      id: row.id,
      name: row.name,
      nameTh: row.nameTh,
      description: row.description,
      descriptionTh: row.descriptionTh,
      itemIds: row.itemIds as string[],
      enabled: row.enabled,
      createdAt: row.createdAt,
    };
  }

  async list(): Promise<CheckTemplate[]> {
    const rows: TemplateRow[] = await this.db
      .select()
      .from(checkTemplates)
      .orderBy(desc(checkTemplates.createdAt));
    return rows.map((row: TemplateRow) => this.toTemplate(row));
  }

  async getById(id: string): Promise<CheckTemplate> {
    const rows: TemplateRow[] = await this.db
      .select()
      .from(checkTemplates)
      .where(eq(checkTemplates.id, id));
    if (rows.length === 0) throw new LocalizedHttpException('errors.templateNotFound', {}, HttpStatus.NOT_FOUND);
    return this.toTemplate(rows[0]);
  }

  async create(dto: CreateTemplateRequest): Promise<CheckTemplate> {
    const values: typeof checkTemplates.$inferInsert = {
      name: dto.name,
      nameTh: dto.nameTh,
      description: dto.description ?? null,
      descriptionTh: dto.descriptionTh ?? null,
      itemIds: dto.itemIds,
      enabled: dto.enabled ?? true,
    };
    const rows: TemplateRow[] = await this.db
      .insert(checkTemplates)
      .values(values)
      .returning();
    return this.toTemplate(rows[0]);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateTemplateRequest,
  ): Promise<CheckTemplate> {
    const patch: Partial<typeof checkTemplates.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.nameTh !== undefined) patch.nameTh = dto.nameTh;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.descriptionTh !== undefined) patch.descriptionTh = dto.descriptionTh;
    if (dto.itemIds !== undefined) patch.itemIds = dto.itemIds;
    if (dto.enabled !== undefined) patch.enabled = dto.enabled;
    if (Object.keys(patch).length === 0) {
      throw new LocalizedHttpException('errors.noUpdateFields', {}, HttpStatus.BAD_REQUEST);
    }
    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = userId;
    const rows: TemplateRow[] = await this.db
      .update(checkTemplates)
      .set(patch)
      .where(eq(checkTemplates.id, id))
      .returning();
    if (rows.length === 0) throw new LocalizedHttpException('errors.templateNotFound', {}, HttpStatus.NOT_FOUND);
    return this.toTemplate(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const rows = await this.db
      .delete(checkTemplates)
      .where(eq(checkTemplates.id, id))
      .returning({ id: checkTemplates.id });
    if (rows.length === 0) throw new LocalizedHttpException('errors.templateNotFound', {}, HttpStatus.NOT_FOUND);
  }
}
