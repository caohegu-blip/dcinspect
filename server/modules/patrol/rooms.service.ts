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
import { checkPlans, rooms } from '@server/database/schema';
import type {
  MachineRoom,
  CreateRoomRequest,
  UpdateRoomRequest,
} from '@shared/api.interface';

type RoomRow = typeof rooms.$inferSelect;

@Injectable()
export class RoomsService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  private toRoom(row: RoomRow): MachineRoom {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      nameTh: row.nameTh,
      address: row.address,
      addressTh: row.addressTh,
      lat: row.lat,
      lng: row.lng,
      ownerId: row.ownerId,
      ownerName: row.ownerName,
      ownerNameTh: row.ownerNameTh,
      enabled: row.enabled,
      createdAt: row.createdAt,
    };
  }

  async list(): Promise<MachineRoom[]> {
    const rows: RoomRow[] = await this.db
      .select()
      .from(rooms)
      .orderBy(desc(rooms.createdAt));
    return rows.map((row: RoomRow) => this.toRoom(row));
  }

  async create(dto: CreateRoomRequest): Promise<MachineRoom> {
    const values: typeof rooms.$inferInsert = {
      code: dto.code,
      name: dto.name,
      nameTh: dto.nameTh,
      address: dto.address ?? null,
      addressTh: dto.addressTh ?? null,
      lat: dto.lat ?? null,
      lng: dto.lng ?? null,
      ownerId: dto.ownerId ?? null,
      ownerName: dto.ownerName ?? null,
      ownerNameTh: dto.ownerNameTh ?? null,
      enabled: dto.enabled ?? true,
    };
    const rows: RoomRow[] = await this.db
      .insert(rooms)
      .values(values)
      .returning();
    return this.toRoom(rows[0]);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateRoomRequest,
  ): Promise<MachineRoom> {
    const patch: Partial<typeof rooms.$inferInsert> = {};
    if (dto.code !== undefined) patch.code = dto.code;
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.nameTh !== undefined) patch.nameTh = dto.nameTh;
    if (dto.address !== undefined) patch.address = dto.address;
    if (dto.addressTh !== undefined) patch.addressTh = dto.addressTh;
    if (dto.lat !== undefined) patch.lat = dto.lat;
    if (dto.lng !== undefined) patch.lng = dto.lng;
    if (dto.ownerId !== undefined) patch.ownerId = dto.ownerId;
    if (dto.ownerName !== undefined) patch.ownerName = dto.ownerName;
    if (dto.ownerNameTh !== undefined) patch.ownerNameTh = dto.ownerNameTh;
    if (dto.enabled !== undefined) patch.enabled = dto.enabled;
    if (Object.keys(patch).length === 0) {
      throw new LocalizedHttpException('errors.noUpdateFields', {}, HttpStatus.BAD_REQUEST);
    }
    patch.updatedAt = new Date().toISOString();
    patch.updatedBy = userId;
    const rows: RoomRow[] = await this.db
      .update(rooms)
      .set(patch)
      .where(eq(rooms.id, id))
      .returning();
    if (rows.length === 0) throw new LocalizedHttpException('errors.roomNotFound', {}, HttpStatus.NOT_FOUND);
    return this.toRoom(rows[0]);
  }

  async remove(id: string): Promise<void> {
    const referenced = (await this.db
      .select({ roomIds: checkPlans.roomIds })
      .from(checkPlans))
      .some((plan) => plan.roomIds.includes(id));
    if (referenced) {
      throw new LocalizedHttpException('errors.roomReferenced', {}, HttpStatus.CONFLICT);
    }
    const rows = await this.db
      .delete(rooms)
      .where(eq(rooms.id, id))
      .returning({ id: rooms.id });
    if (rows.length === 0) throw new LocalizedHttpException('errors.roomNotFound', {}, HttpStatus.NOT_FOUND);
  }
}
