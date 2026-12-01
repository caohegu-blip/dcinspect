import { BadRequestException, Controller, Get, HttpStatus, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { LocalizedHttpException } from '../../common/interfaces/localized-exception';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'express';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const UPLOAD_DIR = join(process.env.DCINSPECT_DATA_DIR ?? join(process.env.LOCALAPPDATA ?? process.cwd(), 'dcinspect'), 'uploads');

@Controller('api/files')
export class FilesController {
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  upload(@UploadedFile() file?: Express.Multer.File): { url: string } {
    if (!file) throw new LocalizedHttpException('errors.fileMissing', {}, HttpStatus.BAD_REQUEST);
    if (!file.mimetype.startsWith('image/')) throw new LocalizedHttpException('errors.imageOnly', {}, HttpStatus.BAD_REQUEST);
    const extension = file.mimetype === 'image/png' ? '.png' : '.jpg';
    mkdirSync(UPLOAD_DIR, { recursive: true });
    const name = `${randomUUID()}${extension}`;
    writeFileSync(join(UPLOAD_DIR, name), file.buffer);
    return { url: `/api/files/${name}` };
  }

  @Get(':name')
  download(@Param('name') name: string, @Res() response: Response): void {
    if (!/^[0-9a-f-]+\.(?:png|jpg)$/i.test(name)) throw new BadRequestException('照片地址格式不正确');
    const path = join(UPLOAD_DIR, name);
    if (!existsSync(path)) throw new BadRequestException('照片不存在');
    response.sendFile(path);
  }
}
