import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CanRole, NeedLogin } from '../auth/auth.decorators';
import type { Request } from 'express';
import { resolveRequestLocale } from '../../common/i18n';
import { CheckTasksService } from './check-tasks.service';
import { ReassignTaskDto, SubmitTaskDto } from './dto/check-tasks.dto';
import type {
  CheckTask,
  GenerateTasksResponse,
  TaskListQuery,
  TaskListResponse,
} from '@shared/api.interface';

@Controller('api/tasks')
export class CheckTasksController {
  constructor(private readonly checkTasksService: CheckTasksService) {}

  @Get()
  async list(
    @Req() req: Request,
    @Query() query: Record<string, string | undefined>,
  ): Promise<TaskListResponse> {
    const params: TaskListQuery = {
      status: query.status,
      roomId: query.roomId,
      submittedFrom: query.submittedFrom,
      submittedTo: query.submittedTo,
      page: query.page !== undefined ? Number(query.page) : undefined,
      pageSize: query.pageSize !== undefined ? Number(query.pageSize) : undefined,
    };
    return this.checkTasksService.list(params, req.userContext);
  }

  @Get(':id')
  async getById(
    @Req() req: Request,
    @Param('id') id: string,
  ): Promise<CheckTask> {
    return this.checkTasksService.getById(id, req.userContext);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post('generate')
  async generateAll(): Promise<GenerateTasksResponse> {
    return this.checkTasksService.generateAll();
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post('generate/:planId')
  async generateForPlan(
    @Param('planId') planId: string,
  ): Promise<GenerateTasksResponse> {
    return { created: await this.checkTasksService.generateForPlan(planId) };
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post(':id/reassign')
  async reassign(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: ReassignTaskDto,
  ): Promise<CheckTask> {
    return this.checkTasksService.reassign(id, req.userContext.id, dto.executorId);
  }

  @NeedLogin()
  @Post(':id/submit')
  async submit(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: SubmitTaskDto,
  ): Promise<CheckTask> {
    return this.checkTasksService.submit(
      id,
      req.userContext,
      dto,
      resolveRequestLocale(req),
    );
  }
}
