import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import {
  LOCAL_DATABASE,
  type LocalDatabase,
} from '@server/database/database';
import { checkTasks, exceptionOrders } from '@server/database/schema';

type RoomAccumulator = RoomStat & {
  latestTaskSnapshot: string | null;
  hasTaskSnapshot: boolean;
};

function legacyRoomKey(roomName: string | null, roomNameTh: string | null): string {
  return `legacy:${JSON.stringify([roomName ?? '', roomNameTh ?? ''])}`;
}

function roomKey(roomId: string | null, roomName: string | null, roomNameTh: string | null): string {
  return roomId ? `room:${roomId}` : legacyRoomKey(roomName, roomNameTh);
}
import type {
  RoomStat,
  StatsOverview,
  StatsResponse,
  StatsTrendPoint,
} from '@shared/api.interface';
import { bangkokNow } from './patrol-time';

function pct(part: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

@Injectable()
export class StatsService {
  constructor(
    @Inject(LOCAL_DATABASE) private readonly db: LocalDatabase,
  ) {}

  async getStats(): Promise<StatsResponse> {
    const [overview, trend7, trend30, byRoom] = await Promise.all([
      this.buildOverview(),
      this.buildTrend(7),
      this.buildTrend(30),
      this.buildByRoom(),
    ]);
    return { overview, trend7, trend30, byRoom };
  }

  private async buildOverview(): Promise<StatsOverview> {
    const [taskAgg] = await this.db
      .select({
        total: count(),
        completed:
          sql<number>`sum(case when ${checkTasks.status} = 'completed' then 1 else 0 end)`,
        onTime: sql<number>`sum(case when ${checkTasks.status} = 'completed' and ${checkTasks.submittedAt} <= ${checkTasks.deadline} then 1 else 0 end)`,
      })
      .from(checkTasks);

    const [excAgg] = await this.db
      .select({
        total: count(),
        closed:
          sql<number>`sum(case when ${exceptionOrders.status} = 'closed' then 1 else 0 end)`,
        avgSeconds: sql<
          number | null
        >`avg(case when ${exceptionOrders.status} = 'closed' then (julianday(${exceptionOrders.closedAt}) - julianday(${exceptionOrders.createdAt})) * 86400 end)`,
      })
      .from(exceptionOrders);

    const totalTasks = Number(taskAgg.total ?? 0);
    const completedTasks = Number(taskAgg.completed ?? 0);
    const onTimeTasks = Number(taskAgg.onTime ?? 0);
    const totalExceptions = Number(excAgg.total ?? 0);
    const closedExceptions = Number(excAgg.closed ?? 0);
    const avgSeconds = Number(excAgg.avgSeconds ?? 0);

    return {
      totalTasks,
      completedTasks,
      onTimeTasks,
      completionRate: pct(completedTasks, totalTasks),
      onTimeRate: pct(onTimeTasks, totalTasks),
      totalExceptions,
      closedExceptions,
      closureRate: pct(closedExceptions, totalExceptions),
      avgHandleHours: closedExceptions === 0 ? 0 : Math.round((avgSeconds / 3600) * 10) / 10,
    };
  }

  private async buildTrend(days: number): Promise<StatsTrendPoint[]> {
    const today = bangkokNow().startOf('day');
    const startDay = today.subtract(days - 1, 'day');
    const startDayStr = startDay.format('YYYY-MM-DD');

    const taskRows = await this.db
      .select({ day: checkTasks.plannedDate, cnt: count() })
      .from(checkTasks)
      .where(gte(checkTasks.plannedDate, startDayStr))
      .groupBy(checkTasks.plannedDate);

    const completedDay = () =>
      sql<string>`date(${checkTasks.submittedAt}, '+7 hours')`;
    const completedRows = await this.db
      .select({ day: completedDay(), cnt: count() })
      .from(checkTasks)
      .where(
        and(
          eq(checkTasks.status, 'completed'),
          sql`${completedDay()} >= ${startDayStr}`,
        ),
      )
      .groupBy(completedDay());

    const exceptionDay = () =>
      sql<string>`date(${exceptionOrders.createdAt}, '+7 hours')`;
    const exceptionRows = await this.db
      .select({ day: exceptionDay(), cnt: count() })
      .from(exceptionOrders)
      .where(sql`${exceptionDay()} >= ${startDayStr}`)
      .groupBy(exceptionDay());

    const taskMap = new Map<string, number>();
    for (const row of taskRows) {
      taskMap.set(row.day, Number(row.cnt ?? 0));
    }
    const completedMap = new Map<string, number>();
    for (const row of completedRows) {
      completedMap.set(row.day, Number(row.cnt ?? 0));
    }
    const exceptionMap = new Map<string, number>();
    for (const row of exceptionRows) {
      exceptionMap.set(row.day, Number(row.cnt ?? 0));
    }

    const points: StatsTrendPoint[] = [];
    for (let i = 0; i < days; i += 1) {
      const date = startDay.add(i, 'day').format('YYYY-MM-DD');
      points.push({
        date,
        tasks: taskMap.get(date) ?? 0,
        completed: completedMap.get(date) ?? 0,
        exceptions: exceptionMap.get(date) ?? 0,
      });
    }
    return points;
  }

  private async buildByRoom(): Promise<RoomStat[]> {
    const taskRows = await this.db
      .select({
        roomId: checkTasks.roomId,
        roomName: checkTasks.roomName,
        roomNameTh: checkTasks.roomNameTh,
        latestTaskSnapshot: sql<string>`max(${checkTasks.createdAt})`,
        tasks: count(),
        completed:
          sql<number>`sum(case when ${checkTasks.status} = 'completed' then 1 else 0 end)`,
      })
      .from(checkTasks)
      .groupBy(checkTasks.roomId, checkTasks.roomName, checkTasks.roomNameTh);

    const exceptionRows = await this.db
      .select({
        roomId: checkTasks.roomId,
        roomName: exceptionOrders.roomName,
        roomNameTh: exceptionOrders.roomNameTh,
        exceptions: count(),
      })
      .from(exceptionOrders)
      .leftJoin(checkTasks, eq(exceptionOrders.taskId, checkTasks.id))
      .groupBy(checkTasks.roomId, exceptionOrders.roomName, exceptionOrders.roomNameTh);

    const roomMap = new Map<string, RoomAccumulator>();
    for (const row of taskRows) {
      const key = roomKey(row.roomId, row.roomName, row.roomNameTh);
      const prev = roomMap.get(key);
      const snapshotAt = row.latestTaskSnapshot ?? '';
      if (prev) {
        prev.tasks += Number(row.tasks ?? 0);
        prev.completed += Number(row.completed ?? 0);
        if (!prev.latestTaskSnapshot || snapshotAt > prev.latestTaskSnapshot) {
          prev.roomName = row.roomName ?? '';
          prev.roomNameTh = row.roomNameTh;
          prev.latestTaskSnapshot = snapshotAt;
        }
      } else {
        roomMap.set(key, {
          roomId: row.roomId,
          roomName: row.roomName ?? '',
          roomNameTh: row.roomNameTh,
          tasks: Number(row.tasks ?? 0),
          completed: Number(row.completed ?? 0),
          exceptions: 0,
          latestTaskSnapshot: snapshotAt,
          hasTaskSnapshot: true,
        });
      }
    }
    for (const row of exceptionRows) {
      const key = roomKey(row.roomId, row.roomName, row.roomNameTh);
      const prev = roomMap.get(key);
      const exceptions = Number(row.exceptions ?? 0);
      if (prev) {
        prev.exceptions += exceptions;
        if (!prev.hasTaskSnapshot) {
          prev.roomName ||= row.roomName ?? '';
          prev.roomNameTh ||= row.roomNameTh;
        }
      } else {
        roomMap.set(key, {
          roomId: row.roomId,
          roomName: row.roomName ?? '',
          roomNameTh: row.roomNameTh,
          tasks: 0,
          completed: 0,
          exceptions,
          latestTaskSnapshot: null,
          hasTaskSnapshot: false,
        });
      }
    }
    return Array.from(roomMap.values()).map(({ latestTaskSnapshot: _latest, hasTaskSnapshot: _hasTask, ...stat }) => stat);
  }
}
