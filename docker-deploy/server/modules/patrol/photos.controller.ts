import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { LocalizedHttpException } from '../../common/interfaces/localized-exception';
import type { PhotoViewResponse } from '@shared/api.interface';

@Controller('api/patrol/photos')
export class PhotosController {
  @Get('view')
  view(@Query('url') url?: string): PhotoViewResponse {
    if (!url?.startsWith('/api/files/')) {
      throw new LocalizedHttpException('errors.photoPathInvalid', {}, HttpStatus.BAD_REQUEST);
    }
    return { url };
  }
}
