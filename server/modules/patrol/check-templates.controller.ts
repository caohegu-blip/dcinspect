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
import { CheckTemplatesService } from './check-templates.service';
import {
  SaveTemplateDto,
  UpdateTemplateDto,
} from './dto/check-template.dto';
import type {
  CheckTemplate,
  TemplateListResponse,
} from '@shared/api.interface';

@Controller('api/templates')
export class CheckTemplatesController {
  constructor(
    private readonly checkTemplatesService: CheckTemplatesService,
  ) {}

  @Get()
  async list(): Promise<TemplateListResponse> {
    const items: CheckTemplate[] =
      await this.checkTemplatesService.list();
    return { items };
  }

  @Get(':id')
  async getById(@Param('id') id: string): Promise<CheckTemplate> {
    return this.checkTemplatesService.getById(id);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post()
  async create(@Body() dto: SaveTemplateDto): Promise<CheckTemplate> {
    return this.checkTemplatesService.create(dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Patch(':id')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateTemplateDto,
  ): Promise<CheckTemplate> {
    const { id: userId } = req.userContext;
    return this.checkTemplatesService.update(id, userId, dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: true }> {
    await this.checkTemplatesService.remove(id);
    return { success: true };
  }
}
