import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request, { type Test } from 'supertest';
import { eq } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { validationExceptionFactory } from '../../common/validation';
import { LOCAL_DATABASE, type LocalDatabase } from '../../database/database';
import {
  assignmentEvents,
  checkPlans,
  checkTasks,
  users,
} from '../../database/schema';
import { AuthService } from '../auth/auth.service';
import { CheckTasksService } from './check-tasks.service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const INSPECTOR_A_ID = '22222222-2222-4222-8222-222222222222';
const INSPECTOR_B_ID = '33333333-3333-4333-8333-333333333333';
const DISABLED_ID = '44444444-4444-4444-8444-444444444444';
const LEGACY_INSPECTOR_ID = '00000000-0000-4000-8000-000000000002';
const SEED_ROOM_ID = '20000000-0000-4000-8000-000000000001';
const SEED_TEMPLATE_ID = '30000000-0000-4000-8000-000000000001';
const PASSWORD = 'TaskOwnership#2026';

describe('personal task ownership HTTP API', () => {
  let app: INestApplication;
  let db: LocalDatabase;
  let dataDir: string;
  let adminToken: string;
  let inspectorAToken: string;
  let inspectorBToken: string;

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'dcinspect-task-ownership-'));
    process.env.DCINSPECT_DATA_DIR = dataDir;
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({
      transform: true,
      whitelist: true,
      exceptionFactory: validationExceptionFactory,
    }));
    await app.init();
    db = app.get(LOCAL_DATABASE);
    const auth = app.get(AuthService);
    await auth.createUser({
      id: ADMIN_ID,
      username: 'task-admin',
      password: PASSWORD,
      name: '任务管理员',
      nameTh: 'ผู้ดูแลงาน',
      employeeId: 'TASK-ADMIN',
      role: 'admin',
    });
    await auth.createUser({
      id: INSPECTOR_A_ID,
      username: 'inspector-a',
      password: PASSWORD,
      name: '巡检员甲',
      nameTh: 'ผู้ตรวจสอบ ก',
      employeeId: 'TASK-A',
      role: 'inspector',
    });
    await auth.createUser({
      id: INSPECTOR_B_ID,
      username: 'inspector-b',
      password: PASSWORD,
      name: '巡检员乙',
      nameTh: null,
      employeeId: 'TASK-B',
      role: 'inspector',
    });
    await auth.createUser({
      id: DISABLED_ID,
      username: 'disabled-inspector',
      password: PASSWORD,
      name: '停用巡检员',
      nameTh: 'ผู้ตรวจสอบที่ปิดใช้งาน',
      employeeId: 'TASK-DISABLED',
      role: 'inspector',
    });
    db.update(users).set({ enabled: false }).where(eq(users.id, DISABLED_ID)).run();
    db.insert(users).values({
      id: LEGACY_INSPECTOR_ID,
      username: 'legacy-task-inspector',
      passwordHash: 'retained-legacy-hash',
      name: '旧共享巡检员',
      nameTh: 'ผู้ตรวจสอบร่วมเดิม',
      employeeId: 'LEGACY-TASK-INSPECTOR',
      role: 'inspector',
      enabled: false,
    }).run();
    adminToken = await login('task-admin');
    inspectorAToken = await login('inspector-a');
    inspectorBToken = await login('inspector-b');
  });

  afterAll(async () => {
    await app.close();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function login(username: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    expect(response.status).toBe(201);
    return response.body.accessToken as string;
  }

  function withToken(test: Test, token: string): Test {
    return test.set('Authorization', `Bearer ${token}`);
  }

  function insertTask(
    executorId: string,
    status: 'pending' | 'overdue' | 'completed' = 'pending',
  ): string {
    const executor = db.select().from(users).where(eq(users.id, executorId)).get();
    const id = randomUUID();
    const now = new Date().toISOString();
    db.insert(checkTasks).values({
      id,
      taskNo: `OWN-${id}`,
      planId: null,
      planName: '归属测试计划',
      roomId: SEED_ROOM_ID,
      roomName: '归属测试机房',
      frequency: 'cron',
      periodKey: `ownership:${id}`,
      executorId,
      executorName: executor?.name ?? '旧执行人',
      executorNameTh: executor?.nameTh ?? null,
      plannedDate: '2026-12-02',
      deadline: new Date(Date.now() + 60_000).toISOString(),
      status,
      items: [],
      submittedAt: status === 'completed' ? now : null,
      createdAt: now,
      updatedAt: now,
    }).run();
    return id;
  }

  it('filters inspector list totals and hides another inspector task detail while admins see all', async () => {
    const firstOwnId = insertTask(INSPECTOR_A_ID);
    insertTask(INSPECTOR_A_ID);
    const otherId = insertTask(INSPECTOR_B_ID);

    const ownList = await withToken(
      request(app.getHttpServer()).get('/api/tasks?page=1&pageSize=1'),
      inspectorAToken,
    );
    const ownDetail = await withToken(
      request(app.getHttpServer()).get(`/api/tasks/${firstOwnId}`),
      inspectorAToken,
    );
    const hiddenDetail = await withToken(
      request(app.getHttpServer()).get(`/api/tasks/${otherId}`),
      inspectorAToken,
    );
    const adminDetail = await withToken(
      request(app.getHttpServer()).get(`/api/tasks/${otherId}`),
      adminToken,
    );

    expect(ownList.status).toBe(200);
    expect(ownList.body).toMatchObject({ total: 2, page: 1, pageSize: 1 });
    expect(ownList.body.items).toHaveLength(1);
    expect(ownList.body.items[0].executorId).toBe(INSPECTOR_A_ID);
    expect(ownDetail.status).toBe(200);
    expect(hiddenDetail.status).toBe(404);
    expect(adminDetail.status).toBe(200);
  });

  it('allows admin and inspector assignees to submit their own tasks but forbids every substitute', async () => {
    const inspectorTaskId = insertTask(INSPECTOR_A_ID);
    const adminTaskId = insertTask(ADMIN_ID);

    const otherInspector = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${inspectorTaskId}/submit`),
      inspectorBToken,
    ).send({ items: [] });
    const substituteAdmin = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${inspectorTaskId}/submit`),
      adminToken,
    ).send({ items: [] });
    const inspectorOwn = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${inspectorTaskId}/submit`),
      inspectorAToken,
    ).send({ items: [] });
    const adminOwn = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${adminTaskId}/submit`),
      adminToken,
    ).send({ items: [] });

    expect(otherInspector.status).toBe(403);
    expect(substituteAdmin.status).toBe(403);
    expect(inspectorOwn.status).toBe(201);
    expect(adminOwn.status).toBe(201);
  });

  it('validates active personal plan assignees and writes database name snapshots instead of request names', async () => {
    const payload = {
      name: '个人执行计划',
      nameTh: 'แผนผู้รับผิดชอบส่วนบุคคล',
      roomIds: [SEED_ROOM_ID],
      templateId: SEED_TEMPLATE_ID,
      cronExpression: '0 9 * * *',
      executorId: INSPECTOR_B_ID,
      executorName: '伪造姓名',
      executorNameTh: 'ชื่อปลอม',
      deadlineHours: 2,
    };
    const created = await withToken(
      request(app.getHttpServer()).post('/api/plans'),
      adminToken,
    ).send(payload);
    const missing = await withToken(
      request(app.getHttpServer()).post('/api/plans'),
      adminToken,
    ).send({ ...payload, name: '不存在执行人', executorId: randomUUID() });
    const disabled = await withToken(
      request(app.getHttpServer()).post('/api/plans'),
      adminToken,
    ).send({ ...payload, name: '停用执行人', executorId: DISABLED_ID });
    const legacy = await withToken(
      request(app.getHttpServer()).post('/api/plans'),
      adminToken,
    ).send({ ...payload, name: '旧共享执行人', executorId: LEGACY_INSPECTOR_ID });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      executorId: INSPECTOR_B_ID,
      executorName: '巡检员乙',
      executorNameTh: null,
    });
    expect(missing.status).toBe(400);
    expect(disabled.status).toBe(400);
    expect(legacy.status).toBe(400);

    const patched = await withToken(
      request(app.getHttpServer()).patch(`/api/plans/${created.body.id}`),
      adminToken,
    ).send({
      executorId: ADMIN_ID,
      executorName: '另一个伪造姓名',
      executorNameTh: 'ชื่อปลอมอีกชื่อ',
    });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({
      executorId: ADMIN_ID,
      executorName: '任务管理员',
      executorNameTh: 'ผู้ดูแลงาน',
    });
  });

  it('reassigns overdue work atomically with database snapshots and an append-only assignment event', async () => {
    const taskId = insertTask(INSPECTOR_A_ID, 'overdue');

    const forbidden = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${taskId}/reassign`),
      inspectorAToken,
    ).send({ executorId: INSPECTOR_B_ID });
    const reassigned = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${taskId}/reassign`),
      adminToken,
    ).send({ executorId: INSPECTOR_B_ID });

    expect(forbidden.status).toBe(403);
    expect(reassigned.status).toBe(201);
    expect(reassigned.body).toMatchObject({
      id: taskId,
      status: 'overdue',
      executorId: INSPECTOR_B_ID,
      executorName: '巡检员乙',
      executorNameTh: null,
    });
    expect(db.select().from(assignmentEvents).where(eq(assignmentEvents.entityId, taskId)).all())
      .toEqual([
        expect.objectContaining({
          entityType: 'task',
          entityId: taskId,
          fromUserId: INSPECTOR_A_ID,
          toUserId: INSPECTOR_B_ID,
          actorUserId: ADMIN_ID,
        }),
      ]);
  });

  it('treats reassignment to the current executor as a no-op without a fake audit event', async () => {
    const taskId = insertTask(INSPECTOR_A_ID);

    const response = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${taskId}/reassign`),
      adminToken,
    ).send({ executorId: INSPECTOR_A_ID });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ id: taskId, executorId: INSPECTOR_A_ID });
    expect(db.select().from(assignmentEvents).where(eq(assignmentEvents.entityId, taskId)).all())
      .toHaveLength(0);
  });

  it('rejects invalid reassignments and preserves completed task history', async () => {
    const taskId = insertTask(INSPECTOR_A_ID);
    const completedId = insertTask(INSPECTOR_A_ID, 'completed');

    for (const executorId of [randomUUID(), DISABLED_ID, LEGACY_INSPECTOR_ID]) {
      const response = await withToken(
        request(app.getHttpServer()).post(`/api/tasks/${taskId}/reassign`),
        adminToken,
      ).send({ executorId });
      expect(response.status).toBe(400);
    }
    const completed = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/${completedId}/reassign`),
      adminToken,
    ).send({ executorId: INSPECTOR_B_ID });

    expect(completed.status).toBe(409);
    expect(db.select().from(checkTasks).where(eq(checkTasks.id, completedId)).get())
      .toMatchObject({ executorId: INSPECTOR_A_ID, executorName: '巡检员甲', status: 'completed' });
    expect(db.select().from(assignmentEvents).where(eq(assignmentEvents.entityId, completedId)).all())
      .toHaveLength(0);
  });

  it('pauses an enabled plan and skips generation when its assignee is disabled or missing', async () => {
    for (const executorId of [DISABLED_ID, randomUUID()]) {
      const planId = randomUUID();
      db.insert(checkPlans).values({
        id: planId,
        name: '失效执行人计划',
        nameTh: 'แผนผู้รับผิดชอบที่ใช้ไม่ได้',
        templateId: SEED_TEMPLATE_ID,
        executorId,
        executorName: '旧执行人快照',
        deadlineHours: 2,
        enabled: true,
        roomIds: [SEED_ROOM_ID],
        cronExpression: '0 9 * * *',
      }).run();

      const generated = await withToken(
        request(app.getHttpServer()).post(`/api/tasks/generate/${planId}`),
        adminToken,
      );

      expect(generated.status).toBe(201);
      expect(generated.body).toEqual({ created: 0 });
      expect(db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get()?.enabled).toBe(false);
      expect(db.select().from(checkTasks).where(eq(checkTasks.planId, planId)).all()).toHaveLength(0);
    }
  });

  it('does not manually generate tasks from a disabled plan with an active assignee', async () => {
    const planId = randomUUID();
    db.insert(checkPlans).values({
      id: planId,
      name: '未显式启用计划',
      nameTh: 'แผนที่ยังไม่ได้เปิดใช้งาน',
      templateId: SEED_TEMPLATE_ID,
      executorId: INSPECTOR_A_ID,
      executorName: '巡检员甲',
      executorNameTh: 'ผู้ตรวจสอบ ก',
      deadlineHours: 2,
      enabled: false,
      roomIds: [SEED_ROOM_ID],
      cronExpression: '0 9 * * *',
    }).run();

    const generated = await withToken(
      request(app.getHttpServer()).post(`/api/tasks/generate/${planId}`),
      adminToken,
    );

    expect(generated.status).toBe(201);
    expect(generated.body).toEqual({ created: 0 });
    expect(db.select().from(checkTasks).where(eq(checkTasks.planId, planId)).all()).toHaveLength(0);
    expect(db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get()?.enabled).toBe(false);
  });

  it('does not insert a task when account disablement pauses the plan during generation', async () => {
    const planId = randomUUID();
    db.insert(checkPlans).values({
      id: planId,
      name: '生成停用竞态计划',
      nameTh: 'แผนทดสอบการแข่งขันระหว่างการสร้างและการปิดใช้งาน',
      templateId: SEED_TEMPLATE_ID,
      executorId: INSPECTOR_B_ID,
      executorName: '巡检员乙',
      executorNameTh: null,
      deadlineHours: 2,
      enabled: true,
      roomIds: [SEED_ROOM_ID],
      cronExpression: '0 9 * * *',
    }).run();

    const service = app.get(CheckTasksService);
    const originalSnapshotItems = service['snapshotItems'].bind(service);
    let releaseSnapshot!: () => void;
    const snapshotGate = new Promise<void>((resolve) => { releaseSnapshot = resolve; });
    let markSnapshotStarted!: () => void;
    const snapshotStarted = new Promise<void>((resolve) => { markSnapshotStarted = resolve; });
    service['snapshotItems'] = async (templateId: string) => {
      markSnapshotStarted();
      await snapshotGate;
      return originalSnapshotItems(templateId);
    };

    try {
      const generation = withToken(
        request(app.getHttpServer()).post(`/api/tasks/generate/${planId}`),
        adminToken,
      ).then((response) => response);
      await snapshotStarted;
      const disabled = await withToken(
        request(app.getHttpServer()).patch(`/api/users/${INSPECTOR_B_ID}`),
        adminToken,
      ).send({ enabled: false });
      expect(disabled.status).toBe(200);
      releaseSnapshot();
      const generated = await generation;

      expect(generated.status).toBe(201);
      expect(generated.body).toEqual({ created: 0 });
      expect(db.select().from(checkTasks).where(eq(checkTasks.planId, planId)).all()).toHaveLength(0);
      expect(db.select().from(checkPlans).where(eq(checkPlans.id, planId)).get()?.enabled).toBe(false);
    } finally {
      releaseSnapshot();
      service['snapshotItems'] = originalSnapshotItems;
      db.update(users).set({ enabled: true }).where(eq(users.id, INSPECTOR_B_ID)).run();
    }
  });

  it('allows only one winner when submit races with administrator reassignment', async () => {
    const taskId = insertTask(INSPECTOR_A_ID);

    const [submit, reassign] = await Promise.all([
      withToken(
        request(app.getHttpServer()).post(`/api/tasks/${taskId}/submit`),
        inspectorAToken,
      ).send({ items: [] }),
      withToken(
        request(app.getHttpServer()).post(`/api/tasks/${taskId}/reassign`),
        adminToken,
      ).send({ executorId: INSPECTOR_B_ID }),
    ]);

    expect([submit.status, reassign.status].filter((status) => status === 201)).toHaveLength(1);
    const task = db.select().from(checkTasks).where(eq(checkTasks.id, taskId)).get()!;
    const events = db.select().from(assignmentEvents).where(eq(assignmentEvents.entityId, taskId)).all();
    if (submit.status === 201) {
      expect(task).toMatchObject({ status: 'completed', executorId: INSPECTOR_A_ID });
      expect(events).toHaveLength(0);
      expect(reassign.status).toBe(409);
    } else {
      expect(reassign.status).toBe(201);
      expect(task).toMatchObject({ status: 'pending', executorId: INSPECTOR_B_ID });
      expect(events).toHaveLength(1);
      expect(submit.status).toBe(403);
    }
  });
});
