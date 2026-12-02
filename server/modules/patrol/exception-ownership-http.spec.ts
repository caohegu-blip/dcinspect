import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import request, { type Test } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { validationExceptionFactory } from '../../common/validation';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import { assignmentEvents, exceptionOrders, users } from '../../database/schema';
import { AuthService } from '../auth/auth.service';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const REPORTER = '22222222-2222-4222-8222-222222222222';
const HANDLER = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const DISABLED = '55555555-5555-4555-8555-555555555555';
const LEGACY = '00000000-0000-4000-8000-000000000002';
const PASSWORD = 'ExceptionOwnership#2026';

describe('personal exception ownership HTTP API with SQLite', () => {
  let app: INestApplication;
  let db: LocalDatabase;
  let dataDir: string;
  let adminToken: string;
  let reporterToken: string;
  let handlerToken: string;
  let otherToken: string;

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'dcinspect-exception-ownership-'));
    process.env.DCINSPECT_DATA_DIR = dataDir;
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, exceptionFactory: validationExceptionFactory }));
    await app.init();
    db = app.get(LOCAL_DATABASE);
    const auth = app.get(AuthService);
    for (const person of [
      { id: ADMIN, username: 'exception-admin', name: '验收人', nameTh: 'ผู้ตรวจรับ', role: 'admin' as const },
      { id: REPORTER, username: 'exception-reporter', name: '报告人', nameTh: 'ผู้รายงาน', role: 'inspector' as const },
      { id: HANDLER, username: 'exception-handler', name: '处理人', nameTh: 'ผู้รับผิดชอบ', role: 'inspector' as const },
      { id: OTHER, username: 'exception-other', name: '其他人', nameTh: null, role: 'inspector' as const },
      { id: DISABLED, username: 'exception-disabled', name: '停用人', nameTh: null, role: 'inspector' as const },
    ]) {
      await auth.createUser({ ...person, password: PASSWORD, employeeId: `EX-${person.id}` });
    }
    db.update(users).set({ enabled: false }).where(eq(users.id, DISABLED)).run();
    db.insert(users).values({ id: LEGACY, username: 'legacy-exception', passwordHash: 'legacy-hash', name: '旧共享账号', employeeId: 'EX-LEGACY', role: 'inspector', enabled: false }).run();
    adminToken = await login('exception-admin');
    reporterToken = await login('exception-reporter');
    handlerToken = await login('exception-handler');
    otherToken = await login('exception-other');
    const selectable = await as(request(app.getHttpServer()).get('/api/auth/users'), adminToken);
    expect(selectable.status).toBe(200);
    expect(selectable.body.map((user: { id: string }) => user.id)).not.toContain(DISABLED);
    expect(selectable.body.map((user: { id: string }) => user.id)).not.toContain(LEGACY);
  });

  afterAll(async () => {
    await app.close();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
    delete process.env.DCINSPECT_DATA_DIR;
  });

  async function login(username: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ username, password: PASSWORD });
    expect(response.status).toBe(201);
    return response.body.accessToken as string;
  }

  function as(test: Test, token: string): Test {
    return test.set('Authorization', `Bearer ${token}`);
  }

  function insertException(reporterId = REPORTER, handlerId: string | null = null, status = 'open'): string {
    const id = randomUUID();
    db.insert(exceptionOrders).values({
      id, orderNo: `EX-${id}`, taskId: null, taskNo: '旧任务快照', roomName: '历史机房', roomNameTh: 'ห้องเดิม',
      itemName: '历史点检项', itemNameTh: 'รายการเดิม', level: 'important', description: '异常原文', photos: ['old.jpg'],
      reporterId, reporterName: '历史报告人', reporterNameTh: 'ผู้รายงานเดิม',
      handlerId, handlerName: handlerId ? '历史处理人' : null, handlerNameTh: handlerId ? 'ผู้รับผิดชอบเดิม' : null,
      handleNote: null, handlePhotos: [], status,
    }).run();
    return id;
  }

  function events(id: string) {
    return db.select().from(assignmentEvents).where(and(eq(assignmentEvents.entityType, 'exception'), eq(assignmentEvents.entityId, id))).all();
  }

  it('limits inspector lists and details to reporter or current handler, regardless of query parameters', async () => {
    const reported = insertException();
    const handled = insertException(OTHER, HANDLER, 'processing');
    const unrelated = insertException(OTHER);
    const admin = await as(request(app.getHttpServer()).get('/api/exceptions'), adminToken);
    const reporter = await as(request(app.getHttpServer()).get(`/api/exceptions?reporterId=${OTHER}`), reporterToken);
    const handler = await as(request(app.getHttpServer()).get('/api/exceptions?status=processing'), handlerToken);
    const forbidden = await as(request(app.getHttpServer()).get(`/api/exceptions/${unrelated}`), reporterToken);
    expect(admin.status).toBe(200);
    expect(admin.body.items.map((item: { id: string }) => item.id)).toEqual(expect.arrayContaining([reported, handled, unrelated]));
    expect(reporter.status).toBe(200);
    expect(reporter.body.items.map((item: { id: string }) => item.id)).toEqual([reported]);
    expect(handler.body.items.map((item: { id: string }) => item.id)).toEqual([handled]);
    expect(forbidden.status).toBe(403);
    expect((await as(request(app.getHttpServer()).get(`/api/exceptions/${handled}`), handlerToken)).status).toBe(200);
    expect((await as(request(app.getHttpServer()).get(`/api/exceptions/${unrelated}`), adminToken)).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/api/exceptions')).status).toBe(401);
  });

  it('dispatches only as admin to an active personal account, using DB bilingual names and auditing the assignment', async () => {
    const id = insertException();
    const denied = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), reporterToken).send({ handlerId: HANDLER });
    expect(denied.status).toBe(403);
    for (const handlerId of [randomUUID(), DISABLED, LEGACY]) {
      const invalid = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), adminToken).send({ handlerId, handlerName: '伪造' });
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.message).toBe('处理人不存在、已停用或不是可用的个人账号');
    }
    const assigned = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), adminToken).send({ handlerId: HANDLER, handlerName: '伪造', handlerNameTh: 'ปลอม' });
    expect(assigned.status).toBe(201);
    expect(assigned.body).toMatchObject({ status: 'processing', handlerId: HANDLER, handlerName: '处理人', handlerNameTh: 'ผู้รับผิดชอบ' });
    expect(events(id)).toEqual([expect.objectContaining({ entityType: 'exception', fromUserId: null, toUserId: HANDLER, actorUserId: ADMIN })]);
    const duplicate = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), adminToken).send({ handlerId: OTHER });
    expect(duplicate.status).toBe(409);
    expect(events(id)).toHaveLength(1);
  });

  it('reassigns only processing cases as admin, updates snapshot and grants visibility only to the new handler', async () => {
    const id = insertException(REPORTER, HANDLER, 'processing');
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), handlerToken).send({ handlerId: OTHER })).status).toBe(403);
    for (const handlerId of [randomUUID(), DISABLED, LEGACY]) {
      expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken).send({ handlerId })).status).toBe(400);
    }
    const changed = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken).send({ handlerId: OTHER, handlerName: '伪造', handlerNameTh: 'ปลอม' });
    expect(changed.status).toBe(201);
    expect(changed.body).toMatchObject({ status: 'processing', handlerId: OTHER, handlerName: '其他人', handlerNameTh: null });
    expect(events(id)).toEqual([expect.objectContaining({ fromUserId: HANDLER, toUserId: OTHER, actorUserId: ADMIN })]);
    expect((await as(request(app.getHttpServer()).get(`/api/exceptions/${id}`), handlerToken)).status).toBe(403);
    expect((await as(request(app.getHttpServer()).get(`/api/exceptions/${id}`), otherToken)).status).toBe(200);
    expect((await as(request(app.getHttpServer()).get(`/api/exceptions/${id}`), reporterToken)).status).toBe(200);
    const noop = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken).send({ handlerId: OTHER });
    expect(noop.status).toBe(201);
    expect(events(id)).toHaveLength(1);
  });

  it('rejects malformed handler IDs and leaves the exception unchanged', async () => {
    const id = insertException();
    for (const action of ['dispatch', 'reassign']) {
      const response = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/${action}`), adminToken)
        .send({ handlerId: 'not-a-uuid', handlerName: '伪造' });
      expect(response.status).toBe(400);
    }
    expect(db.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get()).toMatchObject({ status: 'open', handlerId: null });
    expect(events(id)).toHaveLength(0);
  });

  it('lets admin dispatch to another admin using database names', async () => {
    const id = insertException();
    const assigned = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), adminToken)
      .send({ handlerId: ADMIN, handlerName: '伪造' });
    expect(assigned.status).toBe(201);
    expect(assigned.body).toMatchObject({ handlerId: ADMIN, handlerName: '验收人', handlerNameTh: 'ผู้ตรวจรับ' });
  });

  it('rejects reassignment outside processing even to an active handler, without audit events', async () => {
    for (const status of ['open', 'checking', 'closed']) {
      const id = insertException(REPORTER, HANDLER, status);
      const response = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken)
        .send({ handlerId: OTHER });
      expect(response.status).toBe(409);
      expect(events(id)).toHaveLength(0);
      expect(db.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get()).toMatchObject({ status, handlerId: HANDLER });
    }
  });

  it('allows only the current assigned handler, including an assigned admin, to submit exact free text and photos', async () => {
    const id = insertException(REPORTER, HANDLER, 'processing');
    const payload = { handleNote: '整改原文 / ข้อความต้นฉบับ', handlePhotos: ['photo.jpg'] };
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), reporterToken).send(payload)).status).toBe(403);
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), adminToken).send(payload)).status).toBe(403);
    const handled = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken).send(payload);
    expect(handled.status).toBe(201);
    expect(handled.body).toMatchObject({ status: 'checking', ...payload });
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken).send(payload)).status).toBe(409);
    const adminCase = insertException(REPORTER, ADMIN, 'processing');
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${adminCase}/handle`), adminToken).send(payload)).status).toBe(201);
  });

  it('rejects non-admin acceptance and preserves historical bilingual snapshots and free text after closing', async () => {
    const id = insertException(REPORTER, HANDLER, 'checking');
    db.update(exceptionOrders).set({ handleNote: '历史整改原文', handlePhotos: ['fixed.jpg'] }).where(eq(exceptionOrders.id, id)).run();
    const payload = { accepted: true, acceptNote: '验收原文 / รับรอง' };
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/accept`), handlerToken).send(payload)).status).toBe(403);
    const closed = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/accept`), adminToken).send(payload);
    expect(closed.status).toBe(201);
    expect(closed.body).toMatchObject({ status: 'closed', reporterName: '历史报告人', reporterNameTh: 'ผู้รายงานเดิม', handlerName: '历史处理人', handlerNameTh: 'ผู้รับผิดชอบเดิม', acceptorName: '验收人', acceptorNameTh: 'ผู้ตรวจรับ', description: '异常原文', handleNote: '历史整改原文', handlePhotos: ['fixed.jpg'], acceptNote: payload.acceptNote });
    db.update(users).set({ name: '改名', nameTh: 'ชื่อใหม่' }).where(eq(users.id, HANDLER)).run();
    const history = await as(request(app.getHttpServer()).get(`/api/exceptions/${id}`), adminToken);
    expect(history.body).toMatchObject({ handlerName: '历史处理人', handlerNameTh: 'ผู้รับผิดชอบเดิม', reporterName: '历史报告人', acceptorName: '验收人' });
    const rejectedReassignment = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken)
      .set('Accept-Language', 'th-TH').send({ handlerId: OTHER });
    expect(rejectedReassignment.status).toBe(409);
    expect(rejectedReassignment.body.error.message).toBe('สามารถมอบหมายใหม่ได้เฉพาะใบแจ้งเหตุผิดปกติที่กำลังดำเนินการเท่านั้น');
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/dispatch`), adminToken).send({ handlerId: OTHER })).status).toBe(409);
    expect(events(id)).toHaveLength(0);
    db.update(users).set({ name: '处理人', nameTh: 'ผู้รับผิดชอบ' }).where(eq(users.id, HANDLER)).run();
  });

  it('records a single winner for concurrent handle versus reassignment and rejects stale handler actions', async () => {
    const id = insertException(REPORTER, HANDLER, 'processing');
    const [handled, reassigned] = await Promise.all([
      as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken).send({ handleNote: '并发整改', handlePhotos: [] }),
      as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken).send({ handlerId: OTHER }),
    ]);
    expect([handled.status, reassigned.status].filter((status) => status === 201)).toHaveLength(1);
    const current = db.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get()!;
    if (handled.status === 201) {
      expect(reassigned.status).toBe(409);
      expect(current).toMatchObject({ status: 'checking', handlerId: HANDLER, handleNote: '并发整改' });
      expect(events(id)).toHaveLength(0);
    } else {
      expect(handled.status).toBe(403);
      expect(current).toMatchObject({ status: 'processing', handlerId: OTHER, handleNote: null });
      expect(events(id)).toHaveLength(1);
      expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken).send({ handleNote: '过期处理人', handlePhotos: [] })).status).toBe(403);
    }
  });

  it('returns a rejection to the same assigned handler without erasing original remediation text', async () => {
    const id = insertException(REPORTER, HANDLER, 'processing');
    const handled = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken)
      .send({ handleNote: '第一次整改原文', handlePhotos: ['first.jpg'] });
    expect(handled.status).toBe(201);
    const rejected = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/accept`), adminToken)
      .send({ accepted: false, acceptNote: '继续整改 / โปรดแก้ไข' });
    expect(rejected.status).toBe(201);
    expect(rejected.body).toMatchObject({ status: 'processing', handlerId: HANDLER, handleNote: '第一次整改原文', handlePhotos: ['first.jpg'], acceptNote: '继续整改 / โปรดแก้ไข' });
    expect((await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/handle`), handlerToken)
      .send({ handleNote: '第二次整改', handlePhotos: ['second.jpg'] })).status).toBe(201);
    expect(events(id)).toHaveLength(0);
  });

  it('rolls back handler change if assignment audit insertion fails', async () => {
    const id = insertException(REPORTER, HANDLER, 'processing');
    db.$client.exec("CREATE TRIGGER reject_exception_audit BEFORE INSERT ON assignment_events WHEN NEW.entity_type = 'exception' BEGIN SELECT RAISE(ABORT, 'forced audit failure'); END;");
    try {
      const response = await as(request(app.getHttpServer()).post(`/api/exceptions/${id}/reassign`), adminToken).send({ handlerId: OTHER });
      expect(response.status).toBe(500);
      expect(JSON.stringify(response.body)).not.toContain('forced audit failure');
      expect(db.select().from(exceptionOrders).where(eq(exceptionOrders.id, id)).get()).toMatchObject({ handlerId: HANDLER, status: 'processing' });
      expect(events(id)).toHaveLength(0);
    } finally {
      db.$client.exec('DROP TRIGGER reject_exception_audit');
    }
  });
});
