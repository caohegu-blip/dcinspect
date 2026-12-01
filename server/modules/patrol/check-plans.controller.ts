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
import { CheckPlansService } from './check-plans.service';
import { SavePlanDto, UpdatePlanDto } from './dto/check-plan.dto';
import type { CheckPlan, PlanListResponse } from '@shared/api.interface';

@Controller('api/plans')
export class CheckPlansController {
  constructor(private readonly checkPlansService: CheckPlansService) {}

  @Get()
  async list(): Promise<PlanListResponse> {
    const items: CheckPlan[] = await this.checkPlansService.list();
    return { items };
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post()
  async create(@Body() dto: SavePlanDto): Promise<CheckPlan> {
    return this.checkPlansService.create(dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Patch(':id')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdatePlanDto,
  ): Promise<CheckPlan> {
    const { id: userId } = req.userContext;
    return this.checkPlansService.update(id, userId, dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: true }> {
    await this.checkPlansService.remove(id);
    return { success: true };
  }
}
