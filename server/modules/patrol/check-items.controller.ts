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
import { CheckItemsService } from './check-items.service';
import {
  SaveCheckItemDto,
  UpdateCheckItemDto,
} from './dto/check-item.dto';
import type {
  CheckItemDef,
  CheckItemListResponse,
} from '@shared/api.interface';

@Controller('api/items')
export class CheckItemsController {
  constructor(private readonly checkItemsService: CheckItemsService) {}

  @Get()
  async list(): Promise<CheckItemListResponse> {
    const items: CheckItemDef[] = await this.checkItemsService.list();
    return { items };
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post()
  async create(@Body() dto: SaveCheckItemDto): Promise<CheckItemDef> {
    return this.checkItemsService.create(dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Patch(':id')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateCheckItemDto,
  ): Promise<CheckItemDef> {
    const { id: userId } = req.userContext;
    return this.checkItemsService.update(id, userId, dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: true }> {
    await this.checkItemsService.remove(id);
    return { success: true };
  }
}
