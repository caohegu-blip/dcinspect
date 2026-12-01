import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import type { PhotoViewResponse } from '@shared/api.interface';

@Controller('api/patrol/photos')
export class PhotosController {
  @Get('view')
  view(@Query('url') url?: string): PhotoViewResponse {
    if (!url?.startsWith('/api/files/')) {
      throw new BadRequestException('照片地址格式不正确');
    }
    return { url };
  }
}
