import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from '@server/database/database';
import {
  checkPlans,
  checkTasks,
  exceptionOrders,
  rooms,
} from '@server/database/schema';
import { bangkokNow } from './patrol-time';
import { RoomsService } from './rooms.service';
import { StatsService } from './stats.service';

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
    const room = await new RoomsService(database.db).create({ code: 'TH-01', name: '中文机房', nameTh: 'ห้องไทย', address: '地址', addressTh: 'ที่อยู่' });
    const items = new (await import('./check-items.service')).CheckItemsService(database.db);
    const item = await items.create({ code: 'I-01', name: '中文项目', nameTh: 'รายการไทย', category: '环境', categoryTh: 'สภาพแวดล้อม', resultType: 'normal_abnormal', required: true, photoMode: 'none', photoCount: 1, exceptionLevel: 'normal', sort: 1 });
    const templates = new (await import('./check-templates.service')).CheckTemplatesService(database.db);
    const template = await templates.create({ name: '中文模板', nameTh: 'เทมเพลตไทย', description: '说明', descriptionTh: 'คำอธิบาย', itemIds: [item.id] });
    const plans = new (await import('./check-plans.service')).CheckPlansService(database.db);
    const plan = await plans.create({ name: '中文计划', nameTh: 'แผนไทย', roomIds: [room.id], templateId: template.id, cronExpression: '0 9 * * *', executorId: 'u1', executorName: '中文执行人', executorNameTh: 'ผู้ตรวจสอบไทย', deadlineHours: 2 });
    expect(plan).toMatchObject({ nameTh: 'แผนไทย', templateNameTh: 'เทมเพลตไทย', roomNamesTh: ['ห้องไทย'] });
    expect((await items.update(item.id, 'u1', { nameTh: '更新泰语' })).nameTh).toBe('更新泰语');
    expect((await new RoomsService(database.db).list())[0].nameTh).toBe('ห้องไทย');
    database.close();
  });
});
