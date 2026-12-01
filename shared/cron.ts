/* 五段式 Cron 表达式（分 时 日 月 周）校验与按分钟匹配，前后端共用 */

const FIELD_RANGES: Array<[number, number]> = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

interface CronField {
  values: Set<number>;
  wildcard: boolean;
}

export interface ParsedCron {
  minute: CronField;
  hour: CronField;
  dayOfMonth: CronField;
  month: CronField;
  dayOfWeek: CronField;
}

function parseCronField(
  field: string,
  min: number,
  max: number,
): CronField | null {
  const values = new Set<number>();
  let wildcard = false;
  for (const part of field.split(',')) {
    const match = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(part);
    if (!match) return null;
    const step = match[3] !== undefined ? Number(match[3]) : 1;
    if (!Number.isInteger(step) || step < 1) return null;
    if (match[1] === '*') {
      if (match[2] !== undefined) return null;
      if (match[3] === undefined) wildcard = true;
      for (let v = min; v <= max; v += step) values.add(v);
    } else {
      const start = Number(match[1]);
      let end = match[2] !== undefined ? Number(match[2]) : start;
      if (match[3] !== undefined && match[2] === undefined) end = max;
      if (start < min || end > max || start > end) return null;
      for (let v = start; v <= end; v += step) values.add(v);
    }
  }
  return { values, wildcard };
}

export function parseCronExpression(expr: string): ParsedCron | null {
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const parsed: CronField[] = [];
  for (let i = 0; i < 5; i += 1) {
    const field = parseCronField(
      fields[i],
      FIELD_RANGES[i][0],
      FIELD_RANGES[i][1],
    );
    if (!field) return null;
    parsed.push(field);
  }
  const dayOfWeek = parsed[4];
  if (dayOfWeek.values.has(7)) {
    dayOfWeek.values.add(0);
    dayOfWeek.values.delete(7);
  }
  return {
    minute: parsed[0],
    hour: parsed[1],
    dayOfMonth: parsed[2],
    month: parsed[3],
    dayOfWeek,
  };
}

export function isValidCronExpression(expr: string): boolean {
  return parseCronExpression(expr) !== null;
}

interface ShanghaiParts {
  minute: number;
  hour: number;
  dayOfMonth: number;
  month: number;
  dayOfWeek: number;
}

/* Asia/Shanghai 固定偏移 UTC+8，无夏令时 */
function shanghaiParts(date: Date): ShanghaiParts {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return {
    minute: shifted.getUTCMinutes(),
    hour: shifted.getUTCHours(),
    dayOfMonth: shifted.getUTCDate(),
    month: shifted.getUTCMonth() + 1,
    dayOfWeek: shifted.getUTCDay(),
  };
}

export function cronMatches(expr: string, date: Date): boolean {
  const cron = parseCronExpression(expr);
  if (!cron) return false;
  const parts = shanghaiParts(date);
  if (!cron.minute.values.has(parts.minute)) return false;
  if (!cron.hour.values.has(parts.hour)) return false;
  if (!cron.month.values.has(parts.month)) return false;
  if (cron.dayOfMonth.wildcard && cron.dayOfWeek.wildcard) return true;
  const domMatch = cron.dayOfMonth.values.has(parts.dayOfMonth);
  const dowMatch = cron.dayOfWeek.values.has(parts.dayOfWeek);
  if (cron.dayOfMonth.wildcard) return dowMatch;
  if (cron.dayOfWeek.wildcard) return domMatch;
  return domMatch || dowMatch;
}
