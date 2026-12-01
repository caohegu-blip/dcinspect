import { randomUUID } from 'node:crypto';
import dayjs from 'dayjs';
import utcPlugin from 'dayjs/plugin/utc';

dayjs.extend(utcPlugin);

/** Asia/Bangkok 固定偏移（UTC+7），不依赖服务器默认时区。 */
const BANGKOK_OFFSET_MINUTES = 7 * 60;

export function bangkokNow(): dayjs.Dayjs {
  return dayjs().utc().utcOffset(BANGKOK_OFFSET_MINUTES);
}

export function toBangkok(date: Date): dayjs.Dayjs {
  return dayjs(date).utc().utcOffset(BANGKOK_OFFSET_MINUTES);
}

export function compactTimestamp(now: dayjs.Dayjs): string {
  return now.format('YYYYMMDDHHmmss');
}

export function randomSuffix(): string {
  return randomUUID().slice(0, 4);
}


