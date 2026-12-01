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
import { ExceptionOrdersService } from './exception-orders.service';
import {
  AcceptExceptionDto,
  DispatchExceptionDto,
  HandleExceptionDto,
} from './dto/exception-orders.dto';
import type {
  ExceptionListResponse,
  ExceptionOrder,
} from '@shared/api.interface';

@Controller('api/exceptions')
export class ExceptionsController {
  constructor(private readonly exceptionOrdersService: ExceptionOrdersService) {}

  @Get()
  async list(@Query('status') status?: string): Promise<ExceptionListResponse> {
    return this.exceptionOrdersService.list(status);
  }

  @Get(':id')
  async getById(@Param('id') id: string): Promise<ExceptionOrder> {
    return this.exceptionOrdersService.getById(id);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post(':id/dispatch')
  async dispatch(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: DispatchExceptionDto,
  ): Promise<ExceptionOrder> {
    const { id: userId, name: userName } = req.userContext;
    return this.exceptionOrdersService.dispatch(
      id,
      userId,
      userName || userId,
      dto,
    );
  }

  @NeedLogin()
  @CanRole(['inspector', 'admin'])
  @Post(':id/handle')
  async handle(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: HandleExceptionDto,
  ): Promise<ExceptionOrder> {
    const { id: userId } = req.userContext;
    return this.exceptionOrdersService.handle(id, userId, dto);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post(':id/accept')
  async accept(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: AcceptExceptionDto,
  ): Promise<ExceptionOrder> {
    const { id: userId, name: userName, nameTh: userNameTh } = req.userContext;
    return this.exceptionOrdersService.accept(
      id,
      userId,
      userName || userId,
      userNameTh,
      dto,
    );
  }
}
