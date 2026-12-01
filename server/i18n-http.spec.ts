import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { validationExceptionFactory } from './common/validation';

describe('bilingual HTTP errors', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.DCINSPECT_DATA_DIR = mkdtempSync(join(tmpdir(), 'dcinspect-i18n-'));
    const moduleRef = await NestFactory.create(AppModule);
    app = moduleRef;
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, exceptionFactory: validationExceptionFactory }));
    app.getHttpAdapter().get('/test-unknown', () => { throw new Error('secret-token/password'); });
    await app.init();
  });

  afterAll(async () => app.close());

  async function token(username: string, password: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ username, password });
    return response.body.accessToken as string;
  }

  it('returns Chinese for missing token by default and zh-CN', async () => {
    const [defaultResponse, zhResponse] = await Promise.all([
      request(app.getHttpServer()).get('/api/rooms'),
      request(app.getHttpServer()).get('/api/rooms').set('Accept-Language', 'zh-CN'),
    ]);
    expect(defaultResponse.status).toBe(401);
    expect(defaultResponse.body.error.message).toBe('请先登录');
    expect(zhResponse.status).toBe(401);
    expect(zhResponse.body.error.message).toBe('请先登录');
  });

  it('returns Thai for missing token with th-TH and q values', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/rooms')
      .set('Accept-Language', 'en-US;q=0.9, th-TH;q=0.8, zh;q=0.7');
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('กรุณาเข้าสู่ระบบก่อน');
  });

  it('falls back to Chinese for unsupported languages', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/rooms')
      .set('Accept-Language', 'en-US, fr-FR;q=0.8');
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('请先登录');
  });

  it('localizes bad login in both languages', async () => {
    const [zhResponse, thResponse] = await Promise.all([
      request(app.getHttpServer()).post('/api/auth/login').set('Accept-Language', 'zh').send({ username: 'bad', password: 'bad' }),
      request(app.getHttpServer()).post('/api/auth/login').set('Accept-Language', 'th').send({ username: 'bad', password: 'bad' }),
    ]);
    expect(zhResponse.status).toBe(401);
    expect(zhResponse.body.error.message).toBe('用户名或密码错误');
    expect(thResponse.status).toBe(401);
    expect(thResponse.body.error.message).toBe('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  });

  it('handles wildcard and q=0 deterministically and hides unknown internals', async () => {
    const wildcard = await request(app.getHttpServer()).get('/api/rooms').set('Accept-Language', '*;q=0.9, th;q=0.1');
    const excluded = await request(app.getHttpServer()).get('/api/rooms').set('Accept-Language', 'th;q=0, zh;q=0');
    const unknown = await request(app.getHttpServer()).get('/test-unknown').set('Accept-Language', 'th');
    expect(wildcard.body.error.message).toBe('请先登录');
    expect(excluded.body.error.message).toBe('请先登录');
    expect(unknown.status).toBe(500);
    expect(unknown.body.error.code).toBe('INTERNAL_ERROR');
    expect(unknown.body.error.message).toBe('เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์');
    expect(unknown.body.error).not.toHaveProperty('stack');
    expect(unknown.body.error).not.toHaveProperty('cause');
    expect(JSON.stringify(unknown.body)).not.toContain('secret-token');
  });

  it('localizes validation failures', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/rooms')
      .set('Accept-Language', 'th-TH')
      .set('Authorization', `Bearer ${await token('admin', 'Admin123!')}`)
      .send({});
    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain('ต้องไม่ว่าง');
    expect(response.body.error.fieldErrors).toEqual(expect.arrayContaining([
      expect.objectContaining({ property: 'name', constraint: 'isNotEmpty' }),
    ]));
  });

  it('localizes role, not-found, conflict, query, and file errors', async () => {
    const inspector = await token('inspector', 'Inspector123!');
    const admin = await token('admin', 'Admin123!');
    const forbidden = await request(app.getHttpServer()).post('/api/rooms').set('Accept-Language', 'th').set('Authorization', `Bearer ${inspector}`).send({});
    const missing = await request(app.getHttpServer()).get('/api/templates/00000000-0000-4000-8000-999999999999').set('Accept-Language', 'th').set('Authorization', `Bearer ${admin}`);
    const invalidQuery = await request(app.getHttpServer()).get('/api/tasks?status=nope').set('Accept-Language', 'th').set('Authorization', `Bearer ${inspector}`);
    const missingFile = await request(app.getHttpServer()).get('/api/files/not-a-photo.txt').set('Accept-Language', 'th').set('Authorization', `Bearer ${inspector}`);
    const conflict = await request(app.getHttpServer()).delete('/api/rooms/20000000-0000-4000-8000-000000000001').set('Accept-Language', 'th').set('Authorization', `Bearer ${admin}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.message).toContain('ไม่มีสิทธิ์');
    expect(missing.status).toBe(404);
    expect(missing.body.error.message).toBe('ไม่พบเทมเพลตการตรวจสอบ');
    expect(invalidQuery.status).toBe(400);
    expect(invalidQuery.body.error.message).toBe('ค่าตัวกรองสถานะงานไม่ถูกต้อง');
    expect(missingFile.status).toBe(400);
    expect(missingFile.body.error.message).toBe('รูปแบบที่อยู่รูปภาพไม่ถูกต้อง');
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.message).toBe('ห้องเซิร์ฟเวอร์นี้ถูกใช้อ้างอิงในแผนการตรวจสอบ ไม่สามารถลบได้');
  });
});
