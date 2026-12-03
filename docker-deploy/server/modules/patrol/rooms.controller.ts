import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { CanRole, NeedLogin } from '../auth/auth.decorators';
import type { Request } from 'express';
import { RoomsService } from './rooms.service';
import { SaveRoomDto, UpdateRoomDto } from './dto/room.dto';
import type {
  MachineRoom,
  RoomListResponse,
} from '@shared/api.interface';

@Controller('api/rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  async list(): Promise<RoomListResponse> {
    const items: MachineRoom[] = await this.roomsService.list();
    return { items };
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post()
  async create(@Body() dto: SaveRoomDto): Promise<MachineRoom> {
    return this.roomsService.create(dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Patch(':id')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateRoomDto,
  ): Promise<MachineRoom> {
    const { id: userId } = req.userContext;
    return this.roomsService.update(id, userId, dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: true }> {
    await this.roomsService.remove(id);
    return { success: true };
  }
}
