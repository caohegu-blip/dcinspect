import { randomUUID } from 'node:crypto';
import { ConflictException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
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
import { StatsService } from './stats.service';
import { CheckTasksService } from './check-tasks.service';
import { ExceptionOrdersService } from './exception-orders.service';
import { SubmitTaskDto } from './dto/check-tasks.dto';

describe('local SQLite patrol services', () => {
  it('returns overview, Bangkok-date trends, and room totals from SQLite', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const today = bangkokNow().format('YYYY-MM-DD');
    const roomId = randomUUID();

    database.db.insert(checkTasks).values({
      id: randomUUID(),
      taskNo: 'TASK-001',
      planId: randomUUID(),
      planName: '每日巡检',
      roomId,
      roomName: '一号机房',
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
      taskId: null,
      taskNo: null,
      roomName: '一号机房',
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
      { roomName: '一号机房', tasks: 1, completed: 1, exceptions: 1 },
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
      .rejects.toBeInstanceOf(ConflictException);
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
    const plans = new (await import('./check-plans.service')).CheckPlansService(database.db);
    const plan = await plans.create({ name: '中文计划', nameTh: 'แผนไทย', roomIds: [secondRoom.id, firstRoom.id], templateId: template.id, cronExpression: '0 9 * * *', executorId: 'u1', executorName: '中文执行人', executorNameTh: 'ผู้ตรวจสอบไทย', deadlineHours: 2 });
    expect(plan).toMatchObject({ nameTh: 'แผนไทย', roomNames: ['中文二号机房', '中文一号机房'], roomNamesTh: ['ห้องไทยสอง', 'ห้องไทยหนึ่ง'], templateNameTh: 'เทมเพลตไทย', executorNameTh: 'ผู้ตรวจสอบไทย' });
    expect((await items.update(item.id, 'u1', { nameTh: '更新泰语' })).nameTh).toBe('更新泰语');
    expect((await roomsService.list()).map((room) => room.nameTh).sort()).toEqual(['ห้องไทยหนึ่ง', 'ห้องไทยสอง'].sort());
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
    database.db.insert(checkPlans).values({ id: planId, name: '计划', nameTh: 'แผน', templateId, executorId: 'executor', executorName: '执行人', executorNameTh: 'ผู้ตรวจสอบ', deadlineHours: 2, enabled: true, roomIds: [roomId], cronExpression: '0 9 * * *', createdAt: now, updatedAt: now }).run();

    const service = new CheckTasksService(database.db);
    expect(await service.generateForPlan(planId)).toBe(1);
    const task = (await service.list({})).items[0];
    expect(task).toMatchObject({ planNameTh: 'แผน', roomNameTh: 'ห้องไทย', executorNameTh: 'ผู้ตรวจสอบ' });
    expect(task.items[0]).toMatchObject({ nameTh: 'รายการไทย', categoryTh: 'สภาพแวดล้อม', standardTh: 'มาตรฐานไทย', methodTh: 'วิธีไทย' });

    database.db.update(checkPlans).set({ nameTh: '计划新泰语' }).run();
    database.db.update(rooms).set({ nameTh: '机房新泰语' }).run();
    database.db.update(checkItems).set({ nameTh: '项目新泰语' }).run();
    const historical = await service.getById(task.id);
    expect(historical.planNameTh).toBe('แผน');
    expect(historical.roomNameTh).toBe('ห้องไทย');
    expect(historical.items[0].nameTh).toBe('รายการไทย');
    database.close();
  });

  it('creates immutable bilingual exception snapshots and preserves legacy items', async () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const taskId = randomUUID();
    const itemId = randomUUID();
    const legacyItem = { itemId: itemId, name: '旧项目', category: '环境', standard: '', method: '', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: 'abnormal', value: '', description: '原始异常说明', photos: [], remark: '' };
    database.db.insert(checkTasks).values({ id: taskId, taskNo: 'T-LEGACY', planId: null, planName: '旧计划', roomId: null, roomName: '旧机房', frequency: 'cron', periodKey: `legacy:${taskId}`, executorId: 'executor', executorName: '执行人', plannedDate: '2026-12-01', deadline: now, status: 'pending', items: [legacyItem], createdAt: now, updatedAt: now }).run();
    database.db.insert(users).values({ id: 'reporter', username: 'reporter', passwordHash: 'x', name: '报告人', nameTh: 'ผู้รายงาน', employeeId: 'E-1', role: 'inspector', enabled: true, createdAt: now, updatedAt: now }).run();

    const service = new CheckTasksService(database.db);
    const task = await service.getById(taskId);
    expect(task.items[0].nameTh).toBeUndefined();
    await (service.submit as any)(taskId, 'reporter', '报告人', 'ผู้รายงาน', { items: task.items });
    const exceptionService = new ExceptionOrdersService(database.db);
    const exception = (await exceptionService.list()).items[0];
    expect(exception).toMatchObject({ roomName: '旧机房', roomNameTh: null, itemName: '旧项目', itemNameTh: null, reporterName: '报告人', reporterNameTh: 'ผู้รายงาน', description: '原始异常说明' });

    await exceptionService.dispatch(exception.id, 'admin', '管理员', { handlerId: 'handler', handlerName: '处理人', handlerNameTh: 'ผู้รับผิดชอบ' });
    await exceptionService.handle(exception.id, 'handler', { handleNote: '整改原文', handlePhotos: [] });
    const accepted = await exceptionService.accept(exception.id, 'admin', '验收人', 'ผู้ตรวจรับ', { accepted: true, acceptNote: '验收原文' });
    expect(accepted).toMatchObject({ handlerNameTh: 'ผู้รับผิดชอบ', acceptorNameTh: 'ผู้ตรวจรับ', handleNote: '整改原文', acceptNote: '验收原文' });
    database.close();
  });
  it('retains Thai task item snapshots through whitelist validation', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const result = await pipe.transform({ items: [{ itemId: 'i', name: '中文', nameTh: 'ไทย', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '', standardTh: 'มาตรฐาน', method: '', methodTh: 'วิธี', unit: '', resultType: 'normal_abnormal', photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, result: 'normal', value: '', description: '', photos: [], remark: '' }] }, { type: 'body', metatype: SubmitTaskDto });
    expect(result.items[0]).toMatchObject({ nameTh: 'ไทย', categoryTh: 'สภาพแวดล้อม', standardTh: 'มาตรฐาน', methodTh: 'วิธี' });
  });

});
