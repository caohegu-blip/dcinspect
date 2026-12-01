import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from './database';
import { checkPlans, checkTasks, users } from './schema';

describe('local SQLite database', () => {
  it('persists local users and enforces task period uniqueness', () => {
    const database = createLocalDatabase(':memory:');
    const now = new Date().toISOString();
    const planId = randomUUID();
    const roomId = randomUUID();

    database.db
      .insert(users)
      .values({
        id: randomUUID(),
        username: 'admin',
        passwordHash: 'hash',
        name: '管理员',
        employeeId: 'ADMIN001',
        role: 'admin',
        enabled: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const task = {
      id: randomUUID(),
      taskNo: 'T202611300700000001',
      planId,
      planName: '每日巡检',
      roomId,
      roomName: '一号机房',
      frequency: 'cron',
      periodKey: `20261130070000:${roomId}`,
      executorId: 'inspector',
      executorName: '巡检员',
      plannedDate: '2026-11-30',
      deadline: '2026-11-30T09:00:00.000Z',
      status: 'pending',
      items: [],
      createdAt: now,
      updatedAt: now,
    };

    database.db.insert(checkTasks).values(task).run();

    expect(() => database.db.insert(checkTasks).values({ ...task, id: randomUUID() }).run()).toThrow();
    database.db.insert(checkPlans).values({
      id: planId,
      name: '每日巡检',
      templateId: randomUUID(),
      executorId: 'inspector',
      executorName: '巡检员',
      deadlineHours: 2,
      enabled: true,
      roomIds: [roomId],
      cronExpression: '0 7 * * *',
      createdAt: now,
      updatedAt: now,
    }).run();

    expect(database.db.select().from(checkPlans).all()[0].roomIds).toEqual([roomId]);
    expect(database.db.select().from(users).all()).toHaveLength(1);

    database.close();
  });
});
