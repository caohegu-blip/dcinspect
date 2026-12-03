import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request, { type Test } from 'supertest';
import { AppModule } from './app.module';
import { validationExceptionFactory } from './common/validation';
import { LOCAL_DATABASE, type LocalDatabase } from './database/database';
import { checkItems, checkTasks, exceptionOrders } from './database/schema';
import { AuthService } from './modules/auth/auth.service';
import type { TaskCheckItem } from '@shared/api.interface';

const TEST_ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const TEST_INSPECTOR_ID = '22222222-2222-4222-8222-222222222222';

const SEED_ROOM_ID = '20000000-0000-4000-8000-000000000001';
const SEED_TEMPLATE_ID = '30000000-0000-4000-8000-000000000001';
const SEED_PLAN_ID = '40000000-0000-4000-8000-000000000001';
const MISSING_ID = '99999999-9999-4999-8999-999999999999';
const SPECIAL_ITEM_NAME = '温度「A&B」/ห้อง#1';

describe('bilingual HTTP errors', () => {
  const originalDataDir = process.env.DCINSPECT_DATA_DIR;
  let app: INestApplication;
  let db: LocalDatabase;
  let dataDir: string;
  let adminToken: string;
  let inspectorToken: string;

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'dcinspect-i18n-'));
    process.env.DCINSPECT_DATA_DIR = dataDir;
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, exceptionFactory: validationExceptionFactory }));
    app.getHttpAdapter().get('/test-unknown', () => { throw new Error('secret-token/password'); });
    await app.init();
    db = app.get(LOCAL_DATABASE);
    const auth = app.get(AuthService);
    await auth.createUser({ id: TEST_ADMIN_ID, username: 'test-admin', password: 'TestAdminPass#2026', name: '测试管理员', employeeId: 'TEST-ADMIN', role: 'admin' });
    await auth.createUser({ id: TEST_INSPECTOR_ID, username: 'test-inspector', password: 'TestInspectorPass#2026', name: '测试巡检员', employeeId: 'TEST-INSPECTOR', role: 'inspector' });
    adminToken = await token('test-admin', 'TestAdminPass#2026');
    inspectorToken = await token('test-inspector', 'TestInspectorPass#2026');
  });

  afterAll(async () => {
    try {
      await app.close();
    } finally {
      db.$client.close();
      if (originalDataDir === undefined) delete process.env.DCINSPECT_DATA_DIR;
      else process.env.DCINSPECT_DATA_DIR = originalDataDir;
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  async function token(username: string, password: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ username, password });
    return response.body.accessToken as string;
  }

  function withAuth(test: Test, value = adminToken): Test {
    return test.set('Authorization', `Bearer ${value}`);
  }

  function taskItem(overrides: Partial<TaskCheckItem> = {}): TaskCheckItem {
    return {
      itemId: randomUUID(),
      name: SPECIAL_ITEM_NAME,
      nameTh: 'รายการพิเศษ',
      category: '环境',
      categoryTh: 'สภาพแวดล้อม',
      standard: '标准',
      standardTh: 'มาตรฐาน',
      method: '观察',
      methodTh: 'สังเกต',
      unit: '',
      resultType: 'normal_abnormal',
      photoMode: 'none',
      photoCount: 0,
      exceptionLevel: 'normal',
      sort: 1,
      result: '',
      value: '',
      description: '',
      photos: [],
      remark: '',
      ...overrides,
    };
  }

  function insertTask(item: TaskCheckItem): string {
    const id = randomUUID();
    const now = new Date().toISOString();
    db.insert(checkTasks).values({
      id,
      taskNo: `HTTP-${id}`,
      planId: null,
      planName: '测试计划',
      roomId: SEED_ROOM_ID,
      roomName: '测试机房',
      frequency: 'cron',
      periodKey: `http:${id}`,
      executorId: TEST_INSPECTOR_ID,
      executorName: '测试巡检员',
      plannedDate: '2026-12-01',
      deadline: now,
      status: 'pending',
      items: [item],
      createdAt: now,
      updatedAt: now,
    }).run();
    return id;
  }

  function insertException(status: 'open' | 'processing' | 'checking' | 'closed'): string {
    const id = randomUUID();
    const now = new Date().toISOString();
    db.insert(exceptionOrders).values({
      id,
      orderNo: `EX-HTTP-${id}`,
      roomName: '测试机房',
      itemName: SPECIAL_ITEM_NAME,
      level: 'normal',
      description: '异常',
      photos: [],
      reporterId: 'reporter',
      reporterName: '报告人',
      handlerId: TEST_ADMIN_ID,
      handlerName: '测试管理员',
      handlePhotos: [],
      status,
      createdAt: now,
      updatedAt: now,
    }).run();
    return id;
  }

  it.each([
    [undefined, '请先登录'],
    ['zh-CN', '请先登录'],
    ['zh', '请先登录'],
    ['th-TH', 'กรุณาเข้าสู่ระบบก่อน'],
    ['en-US;q=0.9, th-TH;q=0.8, zh;q=0.7', 'กรุณาเข้าสู่ระบบก่อน'],
    ['en-US, fr-FR;q=0.8', '请先登录'],
  ])('negotiates missing-token errors for Accept-Language %s', async (language, expected) => {
    const call = request(app.getHttpServer()).get('/api/rooms');
    if (language) call.set('Accept-Language', language);
    const response = await call;
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: 'UNAUTHORIZED', message: expected });
  });

  it.each([
    ['zh', '请求的接口不存在'],
    ['th-TH', 'ไม่พบเส้นทาง API ที่ร้องขอ'],
  ])('localizes framework 404 routes for %s without leaking method or URL', async (language, expected) => {
    const response = await request(app.getHttpServer())
      .delete('/api/no-such-route')
      .set('Accept-Language', language);
    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND', message: expected });
    expect(response.body.error.message).not.toContain('Cannot');
    expect(response.body.error.message).not.toContain('/api/no-such-route');
  });

  it('localizes a malformed JSON framework 400 without leaking parser text', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Accept-Language', 'th-TH')
      .set('Content-Type', 'application/json')
      .send('{"username":');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'คำขอไม่ถูกต้อง' });
    expect(response.body.error.message).not.toMatch(/JSON|token|Unexpected|position/i);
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

  it('accepts a task snapshot created from a long valid Thai category', async () => {
    const itemId = randomUUID();
    const categoryTh = 'หมวดหมู่'.repeat(8);
    const created = await withAuth(request(app.getHttpServer()).post('/api/items'))
      .set('Accept-Language', 'th')
      .send({ code: `LONG-${itemId}`, name: '长分类项目', nameTh: 'รายการทดสอบ', category: '环境', categoryTh, resultType: 'normal_abnormal', required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1 });
    expect(created.status).toBe(201);
    const snapshot = taskItem({ itemId: created.body.id, categoryTh, result: 'normal' });
    expect(db.select().from(checkItems).all().some((item) => item.id === created.body.id)).toBe(true);
    const taskId = insertTask(snapshot);
    const response = await withAuth(request(app.getHttpServer()).post(`/api/tasks/${taskId}/submit`), inspectorToken)
      .set('Accept-Language', 'th')
      .send({ items: [snapshot] });
    expect(response.status).toBe(201);
    expect(response.body.status).toBe('completed');
    expect(response.body.items[0].categoryTh).toBe(categoryTh);
  });

  it('submits a task containing a valid 21-character item unit snapshot', async () => {
    const unit = 'kilowatt-hours-energy';
    const created = await withAuth(request(app.getHttpServer()).post('/api/items'))
      .set('Accept-Language', 'th')
      .send({ code: `UNIT-${randomUUID()}`, name: '单位项目', nameTh: 'หน่วยพลังงาน', category: '环境', resultType: 'normal_abnormal', unit, required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1 });
    expect(created.status).toBe(201);
    const snapshot = taskItem({ itemId: created.body.id, unit, result: 'normal' });
    const taskId = insertTask(snapshot);
    const response = await withAuth(request(app.getHttpServer()).post(`/api/tasks/${taskId}/submit`), inspectorToken)
      .set('Accept-Language', 'th')
      .send({ items: [snapshot] });
    expect(response.status).toBe(201);
    expect(response.body.items[0].unit).toBe(unit);
  });

  it.each([
    { entity: 'templates', id: SEED_TEMPLATE_ID, field: 'itemIds' },
    { entity: 'plans', id: SEED_PLAN_ID, field: 'roomIds' },
  ])('rejects malformed $entity update ID arrays in Thai', async ({ entity, id, field }) => {
    const response = await withAuth(request(app.getHttpServer()).patch(`/api/${entity}/${id}`))
      .set('Accept-Language', 'th')
      .send({ [field]: ['bad-id'] });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/[ก-๙]/u);
  });

  it.each([
    { field: 'code', value: 'X'.repeat(51) },
    { field: 'name', value: 'X'.repeat(101) },
    { field: 'nameTh', value: 'ก'.repeat(101) },
    { field: 'category', value: 'X'.repeat(33) },
    { field: 'categoryTh', value: 'ก'.repeat(101) },
    { field: 'standardTh', value: 'ก'.repeat(256) },
    { field: 'methodTh', value: 'ก'.repeat(65) },
    { field: 'minValue', value: '1'.repeat(33) },
    { field: 'maxValue', value: '9'.repeat(33) },
  ])('enforces create-equivalent item field length on PATCH $field', async ({ field, value }) => {
    const response = await withAuth(request(app.getHttpServer()).patch('/api/items/10000000-0000-4000-8000-000000000001'))
      .set('Accept-Language', 'th')
      .send({ [field]: value });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/[ก-๙]/u);
  });

  it.each(['minValue', 'maxValue'])('rejects overlong item %s on creation', async (field) => {
    const response = await withAuth(request(app.getHttpServer()).post('/api/items'))
      .set('Accept-Language', 'th')
      .send({ code: `RANGE-${randomUUID()}`, name: '范围项目', nameTh: 'ช่วงค่า', category: '环境', resultType: 'value', required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1, [field]: '9'.repeat(33) });
    expect(response.status).toBe(400);
  });

  const dynamicCases = [
    { key: 'resultRequired', language: 'zh', patch: { photoMode: 'required', result: '', photos: [] }, expected: `点检项「${SPECIAL_ITEM_NAME}」必须填写检查结果` },
    { key: 'resultRequired', language: 'th-TH', patch: { photoMode: 'required', result: '', photos: [] }, expected: 'รายการตรวจสอบ「รายการพิเศษ」ต้องระบุผลการตรวจสอบ' },
    { key: 'photoRequired', language: 'zh', patch: { photoMode: 'required', result: 'normal', photos: [] }, expected: `点检项「${SPECIAL_ITEM_NAME}」必须上传照片` },
    { key: 'photoRequired', language: 'th-TH', patch: { photoMode: 'required', result: 'normal', photos: [] }, expected: 'รายการตรวจสอบ「รายการพิเศษ」ต้องอัปโหลดรูปภาพ' },
    { key: 'abnormalDescriptionRequired', language: 'zh', patch: { photoMode: 'none', result: 'abnormal', description: '' }, expected: `点检项「${SPECIAL_ITEM_NAME}」结果为异常，必须填写异常描述` },
    { key: 'abnormalDescriptionRequired', language: 'th-TH', patch: { photoMode: 'none', result: 'abnormal', description: '' }, expected: 'รายการตรวจสอบ「รายการพิเศษ」มีผลผิดปกติ ต้องระบุรายละเอียดความผิดปกติ' },
  ] as const;

  it.each(dynamicCases)('interpolates $key over real HTTP in $language', async ({ language, patch, expected }) => {
    const item = taskItem(patch);
    const taskId = insertTask(item);
    const response = await withAuth(request(app.getHttpServer()).post(`/api/tasks/${taskId}/submit`), inspectorToken)
      .set('Accept-Language', language)
      .send({ items: [item] });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: expected });
    expect(response.body.error.message).not.toContain('{{');
    expect(response.body.error.message).not.toContain('{name}');
  });

  it.each([
    {
      action: 'dispatch',
      status: 'processing' as const,
      expected: 'สถานะใบแจ้งเหตุผิดปกติไม่ใช่รอดำเนินการ ไม่สามารถมอบหมายงานได้',
      body: { handlerId: TEST_INSPECTOR_ID },
    },
    {
      action: 'handle',
      status: 'open' as const,
      expected: 'สถานะใบแจ้งเหตุผิดปกติไม่ใช่กำลังดำเนินการ ไม่สามารถส่งการแก้ไขได้',
      body: { handleNote: '整改', handlePhotos: [] },
    },
    {
      action: 'accept',
      status: 'processing' as const,
      expected: 'สถานะใบแจ้งเหตุผิดปกติไม่ใช่รอตรวจรับ ไม่สามารถตรวจรับได้',
      body: { accepted: true },
    },
  ])('localizes Thai exception-state conflict for $action', async ({ action, status, expected, body }) => {
    const id = insertException(status);
    const response = await withAuth(request(app.getHttpServer()).post(`/api/exceptions/${id}/${action}`))
      .set('Accept-Language', 'th-TH')
      .send(body);
    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: 'CONFLICT', message: expected });
  });

  it('returns the localized business error for an empty plan roomIds patch', async () => {
    const response = await withAuth(request(app.getHttpServer()).patch(`/api/plans/${SEED_PLAN_ID}`))
      .set('Accept-Language', 'th')
      .send({ roomIds: [] });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'ต้องเชื่อมโยงห้องเซิร์ฟเวอร์อย่างน้อยหนึ่งห้อง' });
  });

  it('localizes multipart upload with no file', async () => {
    const response = await withAuth(request(app.getHttpServer()).post('/api/files')).set('Accept-Language', 'th');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'โปรดเลือกไฟล์ที่จะอัปโหลด' });
  });

  it('localizes multipart upload with a non-image file', async () => {
    const response = await withAuth(request(app.getHttpServer()).post('/api/files'))
      .set('Accept-Language', 'zh')
      .attach('file', Buffer.from('plain text'), { filename: 'note.txt', contentType: 'text/plain' });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: '仅支持上传图片文件' });
  });

  it('localizes Multer LIMIT_FILE_SIZE for an image over 10 MB', async () => {
    const response = await withAuth(request(app.getHttpServer()).post('/api/files'))
      .set('Accept-Language', 'th')
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), { filename: 'large.png', contentType: 'image/png' });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'ขนาดไฟล์เกินขีดจำกัด' });
  });

  it('localizes photos view and files download errors', async () => {
    const photoView = await withAuth(request(app.getHttpServer()).get('/api/patrol/photos/view?url=invalid'), inspectorToken).set('Accept-Language', 'th');
    const invalidPath = await withAuth(request(app.getHttpServer()).get('/api/files/not-a-photo.txt'), inspectorToken).set('Accept-Language', 'zh');
    const missing = await withAuth(request(app.getHttpServer()).get(`/api/files/${MISSING_ID}.png`), inspectorToken).set('Accept-Language', 'th');
    expect(photoView.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'รูปแบบที่อยู่รูปภาพไม่ถูกต้อง' });
    expect(invalidPath.body.error).toMatchObject({ code: 'BAD_REQUEST', message: '照片地址格式不正确' });
    expect(missing.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'ไม่พบรูปภาพ' });
  });

  it('uploads into the temporary data directory and downloads the protected file', async () => {
    const upload = await withAuth(request(app.getHttpServer()).post('/api/files'), inspectorToken)
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'safe.png', contentType: 'image/png' });
    expect(upload.status).toBe(201);
    const name = String(upload.body.url).split('/').pop()!;
    expect(existsSync(join(dataDir, 'uploads', name))).toBe(true);
    const download = await withAuth(request(app.getHttpServer()).get(upload.body.url), inspectorToken);
    expect(download.status).toBe(200);
    expect(download.body).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }, 30_000);

  const baseRoom = { code: 'VAL-ROOM', name: '验证机房', nameTh: 'ห้องตรวจสอบ' };
  const baseItem = {
    code: 'VAL-ITEM', name: '验证项目', nameTh: 'รายการตรวจสอบ', category: '环境',
    resultType: 'normal_abnormal', required: true, photoMode: 'none', photoCount: 0,
    exceptionLevel: 'normal', sort: 1,
  };
  const basePlan = {
    name: '验证计划', nameTh: 'แผนตรวจสอบ', roomIds: [SEED_ROOM_ID], templateId: SEED_TEMPLATE_ID,
    cronExpression: '0 9 * * *', executorId: 'executor', executorName: '执行人', deadlineHours: 2,
  };

  const validationCases: Array<{
    name: string;
    property: string;
    constraint: string;
    numeric?: string;
    call: () => Test;
  }> = [
    { name: 'isUuid', property: 'templateId', constraint: 'isUuid', call: () => withAuth(request(app.getHttpServer()).post('/api/plans')).send({ ...basePlan, templateId: 'not-a-uuid' }) },
    { name: 'maxLength', property: 'name', constraint: 'maxLength', numeric: '100', call: () => withAuth(request(app.getHttpServer()).post('/api/rooms')).send({ ...baseRoom, name: 'x'.repeat(101) }) },
    { name: 'arrayMinSize', property: 'roomIds', constraint: 'arrayMinSize', numeric: '1', call: () => withAuth(request(app.getHttpServer()).post('/api/plans')).send({ ...basePlan, roomIds: [] }) },
    { name: 'isBoolean', property: 'enabled', constraint: 'isBoolean', call: () => withAuth(request(app.getHttpServer()).post('/api/rooms')).send({ ...baseRoom, enabled: 'yes' }) },
    { name: 'isInt', property: 'photoCount', constraint: 'isInt', call: () => withAuth(request(app.getHttpServer()).post('/api/items')).send({ ...baseItem, photoCount: 'zero' }) },
    { name: 'isIn', property: 'resultType', constraint: 'isIn', call: () => withAuth(request(app.getHttpServer()).post('/api/items')).send({ ...baseItem, resultType: 'unsupported' }) },
    { name: 'isArray', property: 'itemIds', constraint: 'isArray', call: () => withAuth(request(app.getHttpServer()).post('/api/templates')).send({ name: '模板', nameTh: 'เทมเพลต', itemIds: 'not-an-array' }) },
    {
      name: 'nested', property: 'items.0.name', constraint: 'isString', call: () => {
        const item = taskItem();
        const taskId = insertTask(item);
        return withAuth(request(app.getHttpServer()).post(`/api/tasks/${taskId}/submit`), inspectorToken).send({ items: [{ ...item, name: 123 }] });
      },
    },
  ];

  it.each(validationCases)('returns structured localized $name validation errors', async ({ property, constraint, numeric, call }) => {
    const response = await call().set('Accept-Language', 'th-TH');
    expect(response.status).toBe(400);
    const fieldError = response.body.error.fieldErrors?.find((entry: { property: string; constraint: string }) => entry.property === property && entry.constraint === constraint);
    expect(fieldError).toEqual(expect.objectContaining({ property, constraint, message: expect.any(String) }));
    expect(fieldError.message).not.toContain('undefined');
    expect(fieldError.message).not.toMatch(/\{\{?|\}\}?/u);
    if (numeric) expect(fieldError.message).toContain(numeric);
  });

  const fixedCases: Array<{
    area: string;
    status: number;
    code: string;
    zh: string;
    th: string;
    call: () => Test;
  }> = [
    { area: 'auth', status: 401, code: 'UNAUTHORIZED', zh: '用户名或密码错误', th: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', call: () => request(app.getHttpServer()).post('/api/auth/login').send({ username: 'bad', password: 'bad' }) },
    { area: 'roles', status: 403, code: 'FORBIDDEN', zh: '无操作权限，请联系管理员分配角色', th: 'ไม่มีสิทธิ์ดำเนินการ โปรดติดต่อผู้ดูแลระบบเพื่อกำหนดบทบาท', call: () => withAuth(request(app.getHttpServer()).post('/api/rooms'), inspectorToken).send(baseRoom) },
    { area: 'rooms', status: 404, code: 'NOT_FOUND', zh: '机房不存在', th: 'ไม่พบห้องเซิร์ฟเวอร์', call: () => withAuth(request(app.getHttpServer()).patch(`/api/rooms/${MISSING_ID}`)).send({ code: 'missing' }) },
    { area: 'items', status: 404, code: 'NOT_FOUND', zh: '点检项目不存在', th: 'ไม่พบรายการตรวจสอบ', call: () => withAuth(request(app.getHttpServer()).patch(`/api/items/${MISSING_ID}`)).send({ code: 'missing' }) },
    { area: 'templates', status: 404, code: 'NOT_FOUND', zh: '点检模板不存在', th: 'ไม่พบเทมเพลตการตรวจสอบ', call: () => withAuth(request(app.getHttpServer()).get(`/api/templates/${MISSING_ID}`)) },
    { area: 'plans', status: 404, code: 'NOT_FOUND', zh: '巡检计划不存在', th: 'ไม่พบแผนการตรวจสอบ', call: () => withAuth(request(app.getHttpServer()).patch(`/api/plans/${MISSING_ID}`)).send({ name: 'missing' }) },
    { area: 'tasks', status: 404, code: 'NOT_FOUND', zh: '任务不存在', th: 'ไม่พบงาน', call: () => withAuth(request(app.getHttpServer()).get(`/api/tasks/${MISSING_ID}`), inspectorToken) },
    { area: 'exceptions', status: 404, code: 'NOT_FOUND', zh: '异常单不存在', th: 'ไม่พบใบแจ้งเหตุผิดปกติ', call: () => withAuth(request(app.getHttpServer()).get(`/api/exceptions/${MISSING_ID}`), inspectorToken) },
  ];

  it.each(fixedCases.flatMap((testCase) => [
    { ...testCase, language: 'zh', expected: testCase.zh },
    { ...testCase, language: 'th-TH', expected: testCase.th },
  ]))('returns the stable $area error in $language', async ({ status, code, language, expected, call }) => {
    const response = await call().set('Accept-Language', language);
    expect(response.status).toBe(status);
    expect(response.body.error).toMatchObject({ code, message: expected });
  });
});
