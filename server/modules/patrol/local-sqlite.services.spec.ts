import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { unlinkSync } from 'node:fs';
import { HttpStatus, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createLocalDatabase } from '@server/database/database';
import {
  checkItems,
  checkPlans,
  checkTasks,
  checkTemplates,
  exceptionOrders,
  rooms,
  users,
} from '@server/database/schema';
import { bangkokNow } from './patrol-time';
import { validate } from 'class-validator';
import { SaveRoomDto } from './dto/room.dto';
import { SaveCheckItemDto } from './dto/check-item.dto';
import { SaveTemplateDto } from './dto/check-template.dto';
import { SavePlanDto } from './dto/check-plan.dto';
import { RoomsService } from './rooms.service';
import { CheckItemsService } from './check-items.service';
import { CheckTemplatesService } from './check-templates.service';
import { CheckPlansService } from './check-plans.service';
import {
  buildCheckItemUpdatePayload,
  buildPlanUpdatePayload,
  buildRoomUpdatePayload,
  buildTemplateUpdatePayload,
} from '../../../client/src/pages/form-payloads';
import { StatsService } from './stats.service';
import { CheckTasksService } from './check-tasks.service';
import { ExceptionOrdersService } from './exception-orders.service';
import { SubmitTaskDto } from './dto/check-tasks.dto';

const taskActor = (
  id: string,
  name = '测试执行人',
  nameTh: string | null = null,
  role: 'admin' | 'inspector' = 'inspector',
) => ({ id, name, nameTh, role });

function insertActiveUser(
  database: ReturnType<typeof createLocalDatabase>['db'],
  id: string,
  name: string,
  nameTh: string | null = null,
  role: 'admin' | 'inspector' = 'inspector',
): void {
  database.insert(users).values({
    id,
    username: `user-${id}`,
    passwordHash: 'test-only-hash',
    name,
    nameTh,
    employeeId: `employee-${id}`,
    role,
    enabled: true,
  }).run();
}

describe('local SQLite patrol services', () => {
  it('returns overview, Bangkok-date trends, and room totals from SQLite', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const today = bangkokNow().format('YYYY-MM-DD');
    const roomId = randomUUID();
    const taskId = randomUUID();

    database.db.insert(checkTasks).values({
      id: taskId,
      taskNo: 'TASK-001',
      planId: randomUUID(),
      planName: '每日巡检',
      roomId,
      roomName: '一号机房',
      roomNameTh: 'ห้องเครื่องหนึ่ง',
      frequency: 'cron',
      periodKey: `period:${roomId}`,
      executorId: 'inspector-1',
      executorName: '巡检员',
      plannedDate: today,
      deadline: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      status: 'completed',
      items: [],
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
    }).run();

    database.db.insert(exceptionOrders).values({
      id: randomUUID(),
      orderNo: 'EX-001',
      taskId,
      taskNo: 'TASK-001',
      roomName: '一号机房',
      roomNameTh: 'ห้องเครื่องหนึ่ง',
      itemName: '温湿度',
      level: 'normal',
      description: '温度异常',
      photos: [],
      reporterId: 'inspector-1',
      reporterName: '巡检员',
      handlePhotos: [],
      status: 'closed',
      closedAt: now,
      createdAt: now,
      updatedAt: now,
    }).run();

    const stats = await new StatsService(database.db).getStats();

    expect(stats.overview).toMatchObject({
      totalTasks: 1,
      completedTasks: 1,
      onTimeTasks: 1,
      totalExceptions: 1,
      closedExceptions: 1,
      completionRate: 100,
      onTimeRate: 100,
      closureRate: 100,
      avgHandleHours: 0,
    });
    expect(stats.trend7.at(-1)).toMatchObject({
      date: today,
      tasks: 1,
      completed: 1,
      exceptions: 1,
    });
    expect(stats.byRoom).toEqual([
      { roomId, roomName: '一号机房', roomNameTh: 'ห้องเครื่องหนึ่ง', tasks: 1, completed: 1, exceptions: 1 },
    ]);

    database.close();
  });

  it('keeps different room ids separate when their Chinese names match', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const today = bangkokNow().format('YYYY-MM-DD');
    const firstRoomId = randomUUID();
    const secondRoomId = randomUUID();
    const firstTaskId = randomUUID();
    const secondTaskId = randomUUID();

    for (const task of [
      { id: firstTaskId, roomId: firstRoomId, roomNameTh: 'ห้องเดียวกัน', taskNo: 'TASK-SAME-1' },
      { id: secondTaskId, roomId: secondRoomId, roomNameTh: 'ห้องเดียวกัน', taskNo: 'TASK-SAME-2' },
    ]) {
      database.db.insert(checkTasks).values({
        ...task,
        planId: randomUUID(),
        planName: '巡检计划',
        roomName: '同名机房',
        frequency: 'cron',
        periodKey: `period:${task.roomId}`,
        executorId: 'inspector-1',
        executorName: '巡检员',
        plannedDate: today,
        deadline: now,
        status: 'completed',
        items: [],
        submittedAt: now,
        createdAt: now,
        updatedAt: now,
      }).run();
      database.db.insert(exceptionOrders).values({
        id: randomUUID(),
        orderNo: `EX-${task.taskNo}`,
        taskId: task.id,
        taskNo: task.taskNo,
        roomName: '同名机房',
        roomNameTh: task.roomNameTh,
        itemName: '温湿度',
        level: 'normal',
        description: '异常',
        photos: [],
        reporterId: 'inspector-1',
        reporterName: '巡检员',
        handlePhotos: [],
        status: 'open',
        createdAt: now,
        updatedAt: now,
      }).run();
    }

    const stats = await new StatsService(database.db).getStats();

    expect(stats.byRoom).toHaveLength(2);
    expect(stats.byRoom).toEqual(expect.arrayContaining([
      { roomId: firstRoomId, roomName: '同名机房', roomNameTh: 'ห้องเดียวกัน', tasks: 1, completed: 1, exceptions: 1 },
      { roomId: secondRoomId, roomName: '同名机房', roomNameTh: 'ห้องเดียวกัน', tasks: 1, completed: 1, exceptions: 1 },
    ]));
    database.close();
  });

  it('aggregates renamed Thai snapshots by room id and displays the latest task name', async () => {
    const database = createLocalDatabase(':memory:');
    const roomId = randomUUID();
    const firstTaskId = randomUUID();
    const oldCreatedAt = '2026-11-30T01:00:00.000Z';
    const newCreatedAt = '2026-12-01T01:00:00.000Z';

    for (const task of [
      { id: firstTaskId, taskNo: 'TASK-OLD', roomNameTh: 'ชื่อห้องเดิม', status: 'completed', createdAt: oldCreatedAt },
      { id: randomUUID(), taskNo: 'TASK-NEW', roomNameTh: 'ชื่อห้องใหม่', status: 'pending', createdAt: newCreatedAt },
    ]) {
      database.db.insert(checkTasks).values({
        id: task.id,
        taskNo: task.taskNo,
        planId: randomUUID(),
        planName: '巡检计划',
        roomId,
        roomName: '同一机房',
        roomNameTh: task.roomNameTh,
        frequency: 'cron',
        periodKey: `period:${task.id}`,
        executorId: 'inspector-1',
        executorName: '巡检员',
        plannedDate: '2026-12-01',
        deadline: newCreatedAt,
        status: task.status,
        items: [],
        submittedAt: task.status === 'completed' ? oldCreatedAt : null,
        createdAt: task.createdAt,
        updatedAt: task.createdAt,
      }).run();
    }
    database.db.insert(exceptionOrders).values({
      id: randomUUID(),
      orderNo: 'EX-OLD-TASK',
      taskId: firstTaskId,
      taskNo: 'TASK-OLD',
      roomName: '同一机房',
      roomNameTh: 'ชื่อห้องเดิม',
      itemName: '温湿度',
      level: 'normal',
      description: '异常',
      photos: [],
      reporterId: 'inspector-1',
      reporterName: '巡检员',
      handlePhotos: [],
      status: 'open',
      createdAt: newCreatedAt,
      updatedAt: newCreatedAt,
    }).run();

    const stats = await new StatsService(database.db).getStats();

    expect(stats.byRoom).toEqual([
      { roomId, roomName: '同一机房', roomNameTh: 'ชื่อห้องใหม่', tasks: 2, completed: 1, exceptions: 1 },
    ]);
    database.close();
  });

  it('refuses to delete a room referenced by a SQLite JSON plan snapshot', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const roomId = randomUUID();

    database.db.insert(rooms).values({
      id: roomId,
      code: 'R001',
      name: '一号机房',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    }).run();
    database.db.insert(checkPlans).values({
      id: randomUUID(),
      name: '每日巡检',
      templateId: randomUUID(),
      executorId: 'inspector-1',
      executorName: '巡检员',
      deadlineHours: 2,
      enabled: true,
      roomIds: [roomId],
      cronExpression: '0 7 * * *',
      createdAt: now,
      updatedAt: now,
    }).run();

    await expect(new RoomsService(database.db).remove(roomId))
      .rejects.toMatchObject({
        translationKey: 'errors.roomReferenced',
        status: HttpStatus.CONFLICT,
      });
    expect(database.db.select().from(rooms).all()).toHaveLength(1);

    database.close();
  });

  it('persists and reads Thai master-data fields', async () => {
    const database = createLocalDatabase(':memory:');
    const roomsService = new RoomsService(database.db);
    const firstRoom = await roomsService.create({ code: 'TH-01', name: '中文一号机房', nameTh: 'ห้องไทยหนึ่ง', address: '地址', addressTh: 'ที่อยู่หนึ่ง' });
    const secondRoom = await roomsService.create({ code: 'TH-02', name: '中文二号机房', nameTh: 'ห้องไทยสอง', address: '地址2', addressTh: 'ที่อยู่สอง' });
    const items = new (await import('./check-items.service')).CheckItemsService(database.db);
    const item = await items.create({ code: 'I-01', name: '中文项目', nameTh: 'รายการไทย', category: '环境', categoryTh: 'สภาพแวดล้อม', resultType: 'normal_abnormal', required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1 });
    const templates = new (await import('./check-templates.service')).CheckTemplatesService(database.db);
    const template = await templates.create({ name: '中文模板', nameTh: 'เทมเพลตไทย', description: '说明', descriptionTh: 'คำอธิบาย', itemIds: [item.id] });
    insertActiveUser(database.db, 'u1', '中文执行人', 'ผู้ตรวจสอบไทย');
    const plans = new (await import('./check-plans.service')).CheckPlansService(database.db);
    const plan = await plans.create({ name: '中文计划', nameTh: 'แผนไทย', roomIds: [secondRoom.id, firstRoom.id], templateId: template.id, cronExpression: '0 9 * * *', executorId: 'u1', executorName: '中文执行人', executorNameTh: 'ผู้ตรวจสอบไทย', deadlineHours: 2 });
    expect(plan).toMatchObject({ nameTh: 'แผนไทย', roomNames: ['中文二号机房', '中文一号机房'], roomNamesTh: ['ห้องไทยสอง', 'ห้องไทยหนึ่ง'], templateNameTh: 'เทมเพลตไทย', executorNameTh: 'ผู้ตรวจสอบไทย' });
    expect((await items.update(item.id, 'u1', { nameTh: '更新泰语' })).nameTh).toBe('更新泰语');
    expect((await roomsService.list()).map((room) => room.nameTh).sort()).toEqual(['ห้องไทยหนึ่ง', 'ห้องไทยสอง'].sort());
    database.close();
  });

  it('clears an existing room Thai name, details, and owner through the update payload and service read', async () => {
    const database = createLocalDatabase(':memory:');
    const service = new RoomsService(database.db);
    const room = await service.create({
      code: 'R-CLEAR', name: '待清空机房', nameTh: 'ห้องเดิม', address: '旧地址', addressTh: 'ที่อยู่เดิม',
      lat: '13.7563', lng: '100.5018', ownerId: 'owner-1', ownerName: '旧负责人', ownerNameTh: 'เจ้าของเดิม',
    });

    await service.update(room.id, 'admin', buildRoomUpdatePayload({
      code: room.code, name: room.name, nameTh: '', address: '', addressTh: '', lat: '', lng: '',
      ownerId: '', ownerName: '', ownerNameTh: '',
    }));

    expect((await service.list()).find(({ id }) => id === room.id)).toMatchObject({
      nameTh: null, address: null, addressTh: null, lat: null, lng: null,
      ownerId: null, ownerName: null, ownerNameTh: null,
    });
    database.close();
  });

  it('clears an existing check item Thai name and auxiliary fields through the update payload and service read', async () => {
    const database = createLocalDatabase(':memory:');
    const service = new CheckItemsService(database.db);
    const item = await service.create({
      code: 'I-CLEAR', name: '待清空项目', nameTh: 'รายการเดิม', category: '环境', categoryTh: 'หมวดเดิม',
      standard: '旧标准', standardTh: 'มาตรฐานเดิม', method: '旧方法', methodTh: 'วิธีเดิม', resultType: 'value',
      unit: '°C', minValue: '18', maxValue: '27', required: true, photoMode: 'none', photoCount: 1,
      exceptionLevel: 'normal', sort: 1,
    });

    await service.update(item.id, 'admin', buildCheckItemUpdatePayload({
      code: item.code, name: item.name, nameTh: '', category: item.category, categoryTh: '', standard: '',
      standardTh: '', method: '', methodTh: '', resultType: 'normal_abnormal', unit: '', minValue: '', maxValue: '',
      required: item.required, photoMode: item.photoMode, photoCount: item.photoCount,
      exceptionLevel: item.exceptionLevel, sort: item.sort,
    }));

    expect((await service.list()).find(({ id }) => id === item.id)).toMatchObject({
      nameTh: null, categoryTh: null, standard: null, standardTh: null, method: null, methodTh: null,
      unit: null, minValue: null, maxValue: null,
    });
    database.close();
  });

  it('clears an existing template Thai name and descriptions through the update payload and service read', async () => {
    const database = createLocalDatabase(':memory:');
    const service = new CheckTemplatesService(database.db);
    const template = await service.create({
      name: '待清空模板', nameTh: 'แม่แบบเดิม', description: '旧说明', descriptionTh: 'คำอธิบายเดิม', itemIds: [],
    });

    await service.update(template.id, 'admin', buildTemplateUpdatePayload({
      name: template.name, nameTh: '', description: '', descriptionTh: '', itemIds: template.itemIds,
    }));

    expect(await service.getById(template.id)).toMatchObject({
      nameTh: null, description: null, descriptionTh: null,
    });
    database.close();
  });

  it('clears an existing plan Thai name and executor Thai snapshot through the update payload and service read', async () => {
    const database = createLocalDatabase(':memory:');
    const roomsService = new RoomsService(database.db);
    const room = await roomsService.create({ code: 'R-PLAN-CLEAR', name: '计划机房', nameTh: 'ห้องแผน' });
    const templatesService = new CheckTemplatesService(database.db);
    const template = await templatesService.create({ name: '计划模板', nameTh: 'แม่แบบแผน', itemIds: [] });
    insertActiveUser(database.db, 'executor-1', '执行人', 'ผู้ตรวจเดิม');
    insertActiveUser(database.db, 'executor-2', '无泰语执行人');
    const service = new CheckPlansService(database.db);
    const plan = await service.create({
      name: '待清空计划', nameTh: 'แผนเดิม', roomIds: [room.id], templateId: template.id,
      cronExpression: '0 9 * * *', executorId: 'executor-1', executorName: '执行人',
      executorNameTh: 'ผู้ตรวจเดิม', deadlineHours: 2,
    });

    await service.update(plan.id, 'admin', buildPlanUpdatePayload({
      name: plan.name, nameTh: '', roomIds: plan.roomIds, templateId: plan.templateId,
      cronExpression: plan.cronExpression, executorId: 'executor-2', executorName: '无泰语执行人',
      executorNameTh: null, deadlineHours: plan.deadlineHours,
    }));

    expect((await service.list()).find(({ id }) => id === plan.id)).toMatchObject({
      nameTh: null, executorId: 'executor-2', executorName: '无泰语执行人', executorNameTh: null,
    });
    database.close();
  });

  it('requires non-empty Chinese and Thai names for master-data creates', async () => {
    for (const dto of [new SaveRoomDto(), new SaveCheckItemDto(), new SaveTemplateDto(), new SavePlanDto()]) {
      Object.assign(dto, { name: '', nameTh: '' });
      const errors = await validate(dto, { skipMissingProperties: true });
      expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(['name', 'nameTh']));
    }
  });
  it('snapshots Thai task masters and item fields at generation time', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const planId = randomUUID();
    const roomId = randomUUID();
    const templateId = randomUUID();
    const itemId = randomUUID();
    database.db.insert(rooms).values({ id: roomId, code: 'R-TH', name: '中文机房', nameTh: 'ห้องไทย', enabled: true, createdAt: now, updatedAt: now }).run();
    database.db.insert(checkItems).values({ id: itemId, code: 'I-TH', name: '中文项目', nameTh: 'รายการไทย', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '中文标准', standardTh: 'มาตรฐานไทย', method: '中文方法', methodTh: 'วิธีไทย', resultType: 'normal_abnormal', unit: '', required: true, photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, enabled: true, createdAt: now, updatedAt: now }).run();
    database.db.insert(checkTemplates).values({ id: templateId, name: '模板', itemIds: [itemId], enabled: true, createdAt: now, updatedAt: now }).run();
    insertActiveUser(database.db, 'executor', '执行人', 'ผู้ตรวจสอบ');
    database.db.insert(checkPlans).values({ id: planId, name: '计划', nameTh: 'แผน', templateId, executorId: 'executor', executorName: '执行人', executorNameTh: 'ผู้ตรวจสอบ', deadlineHours: 2, enabled: true, roomIds: [roomId], cronExpression: '0 9 * * *', createdAt: now, updatedAt: now }).run();

    const service = new CheckTasksService(database.db);
    expect(await service.generateForPlan(planId)).toBe(1);
    const task = (await service.list({}, taskActor('admin', '管理员', null, 'admin'))).items[0];
    expect(task).toMatchObject({ planNameTh: 'แผน', roomNameTh: 'ห้องไทย', executorNameTh: 'ผู้ตรวจสอบ' });
    expect(task.items[0]).toMatchObject({ nameTh: 'รายการไทย', categoryTh: 'สภาพแวดล้อม', standardTh: 'มาตรฐานไทย', methodTh: 'วิธีไทย' });

    database.db.update(checkPlans).set({ nameTh: '计划新泰语' }).run();
    database.db.update(rooms).set({ nameTh: '机房新泰语' }).run();
    database.db.update(checkItems).set({ nameTh: '项目新泰语' }).run();
    const historical = await service.getById(task.id, taskActor('admin', '管理员', null, 'admin'));
    expect(historical.planNameTh).toBe('แผน');
    expect(historical.roomNameTh).toBe('ห้องไทย');
    expect(historical.items[0].nameTh).toBe('รายการไทย');
    const submission = { ...historical.items[0], result: 'abnormal', description: '异常原文' };
    await service.submit(task.id, taskActor('executor', '报告人', 'ผู้รายงาน'), { items: [submission] });
    database.db.update(checkTasks).set({ roomName: '任务后机房', roomNameTh: 'ห้องหลังงาน', items: [{ ...submission, name: '任务后项目', nameTh: 'รายการหลังงาน' }] }).where(eq(checkTasks.id, task.id)).run();
    database.db.update(checkPlans).set({ nameTh: '计划最终泰语' }).where(eq(checkPlans.id, planId)).run();
    database.db.update(rooms).set({ nameTh: '机房最终泰语' }).where(eq(rooms.id, roomId)).run();
    database.db.update(checkItems).set({ nameTh: '项目最终泰语' }).where(eq(checkItems.id, itemId)).run();
    const exception = (await new ExceptionOrdersService(database.db).list(undefined, taskActor('admin', '管理员', null, 'admin'))).items[0];
    expect(exception).toMatchObject({ roomName: '中文机房', roomNameTh: 'ห้องไทย', itemName: '中文项目', itemNameTh: 'รายการไทย', reporterName: '报告人', reporterNameTh: 'ผู้รายงาน' });
    database.close();
  });

  it('creates immutable bilingual exception snapshots and preserves legacy items', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const taskId = randomUUID();
    const itemId = randomUUID();
    const legacyItem = { itemId: itemId, name: '旧项目', category: '环境', standard: '', method: '', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: 'abnormal', value: '', description: '原始异常说明', photos: [], remark: '' };
    database.db.insert(checkTasks).values({ id: taskId, taskNo: 'T-LEGACY', planId: null, planName: '旧计划', roomId: null, roomName: '旧机房', frequency: 'cron', periodKey: `legacy:${taskId}`, executorId: 'reporter', executorName: '报告人', plannedDate: '2026-12-01', deadline: now, status: 'pending', items: [legacyItem], createdAt: now, updatedAt: now }).run();
    database.db.insert(users).values({ id: 'reporter', username: 'reporter', passwordHash: 'x', name: '报告人', nameTh: 'ผู้รายงาน', employeeId: 'E-1', role: 'inspector', enabled: true, createdAt: now, updatedAt: now }).run();

    const service = new CheckTasksService(database.db);
    const reporter = taskActor('reporter', '报告人', 'ผู้รายงาน');
    const task = await service.getById(taskId, reporter);
    expect(task.items[0].nameTh).toBeUndefined();
    await service.submit(taskId, reporter, { items: task.items });
    const exceptionService = new ExceptionOrdersService(database.db);
    const exception = (await exceptionService.list(undefined, taskActor('admin', '管理员', null, 'admin'))).items[0];
    expect(exception).toMatchObject({ roomName: '旧机房', roomNameTh: null, itemName: '旧项目', itemNameTh: null, reporterName: '报告人', reporterNameTh: 'ผู้รายงาน', description: '原始异常说明' });

    insertActiveUser(database.db, 'handler', '处理人', 'ผู้รับผิดชอบ');
    await exceptionService.dispatch(exception.id, 'admin', 'handler');
    await exceptionService.handle(exception.id, 'handler', { handleNote: '整改原文', handlePhotos: [] });
    const accepted = await exceptionService.accept(exception.id, 'admin', '验收人', 'ผู้ตรวจรับ', { accepted: true, acceptNote: '验收原文' });
    expect(accepted).toMatchObject({ handlerNameTh: 'ผู้รับผิดชอบ', acceptorNameTh: 'ผู้ตรวจรับ', handleNote: '整改原文', acceptNote: '验收原文' });
    database.close();
  });
  it.each(['pending', 'overdue'] as const)('accepts only one concurrent submission for an initially %s task and creates one exception set', async (initialStatus) => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const taskId = randomUUID();
    const staticItem = { itemId: 'item-1', name: '任务项目', nameTh: 'รายการงาน', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '任务标准', standardTh: 'มาตรฐานงาน', method: '任务方法', methodTh: 'วิธีงาน', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'urgent', sort: 1, result: '', value: '', description: '', photos: [], remark: '' };
    database.db.insert(checkTasks).values({ id: taskId, taskNo: `T-CONCURRENT-${initialStatus}`, planId: null, planName: '计划', roomId: null, roomName: '机房', roomNameTh: 'ห้อง', frequency: 'cron', periodKey: `period:${taskId}`, executorId: 'reporter', executorName: '报告人', plannedDate: '2026-12-01', deadline: now, status: initialStatus, items: [staticItem], createdAt: now, updatedAt: now }).run();
    const service = new CheckTasksService(database.db);
    const submitted = { ...staticItem, name: '伪造项目', nameTh: 'ปลอม', category: '伪造分类', categoryTh: 'ปลอม', result: 'abnormal', description: '操作者异常原文' };
    const reporter = taskActor('reporter', '报告人', 'ผู้รายงาน');
    const results = await Promise.allSettled([
      service.submit(taskId, reporter, { items: [submitted] }),
      service.submit(taskId, reporter, { items: [submitted] }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({ translationKey: 'errors.taskSubmitted', status: HttpStatus.CONFLICT });
    const task = await service.getById(taskId, reporter);
    expect(task.items[0]).toMatchObject({ name: '任务项目', nameTh: 'รายการงาน', category: '环境', categoryTh: 'สภาพแวดล้อม', result: 'abnormal' });
    const exceptions = database.db.select().from(exceptionOrders).all();
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0]).toMatchObject({ itemName: '任务项目', itemNameTh: 'รายการงาน', level: 'urgent' });
    database.close();
  });

  it('rejects extra or missing task item ids', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const item = { itemId: 'item-1', name: '项目', category: '环境', standard: '', method: '', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: '', value: '', description: '', photos: [], remark: '' };
    const taskId = randomUUID();
    database.db.insert(checkTasks).values({ id: taskId, taskNo: 'T-IDS', planId: null, roomId: null, frequency: 'cron', periodKey: `period:${taskId}`, executorId: 'u', plannedDate: '2026-12-01', deadline: now, status: 'pending', items: [item], createdAt: now, updatedAt: now }).run();
    const service = new CheckTasksService(database.db);
    const actor = taskActor('u', '用户');
    await expect(service.submit(taskId, actor, { items: [{ ...item, itemId: 'extra', result: 'normal' }] }))
      .rejects.toMatchObject({ translationKey: 'errors.snapshotMismatch', status: HttpStatus.BAD_REQUEST });
    await expect(service.submit(taskId, actor, { items: [] }))
      .rejects.toMatchObject({ translationKey: 'errors.snapshotMismatch', status: HttpStatus.BAD_REQUEST });
    database.close();
  });

  it('rolls back task completion when exception insertion fails in SQLite', async () => {
    const path = join(tmpdir(), `dcinspect-phase3-${randomUUID()}.sqlite`);
    const database = createLocalDatabase(path);
    const now = new Date().toISOString();
    const taskId = randomUUID();
    const item = { itemId: 'item-rollback', name: '项目', category: '环境', standard: '', method: '', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: 'abnormal', value: '', description: '异常', photos: [], remark: '' };
    database.db.insert(checkTasks).values({ id: taskId, taskNo: 'T-ROLLBACK', planId: null, roomId: null, frequency: 'cron', periodKey: `period:${taskId}`, executorId: 'u', plannedDate: '2026-12-01', deadline: now, status: 'pending', items: [item], createdAt: now, updatedAt: now }).run();
    const raw = new Database(path);
    raw.exec("CREATE TRIGGER fail_exception_insert BEFORE INSERT ON exception_orders BEGIN SELECT RAISE(ABORT, 'forced exception insert failure'); END;");
    const service = new CheckTasksService(database.db);
    const actor = taskActor('u', '用户');
    await expect(service.submit(taskId, actor, { items: [item] })).rejects.toThrow('forced exception insert failure');
    expect((await service.getById(taskId, actor)).status).toBe('pending');
    expect(database.db.select().from(exceptionOrders).all()).toHaveLength(0);
    raw.close();
    database.close();
    unlinkSync(path);
  });

  it('retains Thai task item snapshots through whitelist validation', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const result = await pipe.transform({ items: [{ itemId: 'i', name: '中文', nameTh: 'ไทย', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '', standardTh: 'มาตรฐาน', method: '', methodTh: 'วิธี', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: 'normal', value: '', description: '', photos: [], remark: '' }] }, { type: 'body', metatype: SubmitTaskDto });
    expect(result.items[0]).toMatchObject({ nameTh: 'ไทย', categoryTh: 'สภาพแวดล้อม', standardTh: 'มาตรฐาน', methodTh: 'วิธี' });
  });

});
