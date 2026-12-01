import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatCompactDate,
  formatDateTime,
  formatNumber,
  formatRelativeDeadline,
  formatWeekday,
} from './format-locale';

describe('localized display formatting', () => {
  const date = new Date('2026-12-01T03:04:00.000Z');

  it('formats dates and weekdays for Chinese and Thai in Bangkok time', () => {
    expect(formatDateTime(date, 'zh')).toContain('10:04');
    expect(formatDateTime(date, 'th')).toContain('10:04');
    expect(formatDate(date, 'zh')).not.toBe(formatDate(date, 'th'));
    expect(formatCompactDate(date, 'zh').length).toBeLessThanOrEqual(5);
    expect(formatCompactDate(date, 'th').length).toBeLessThanOrEqual(5);
    expect(formatWeekday(date, 'zh')).toBe('星期二');
    expect(formatWeekday(date, 'th')).toBe('วันอังคาร');
  });

  it('formats deadlines relatively for Chinese and Thai from a fixed Bangkok clock', () => {
    const now = new Date('2026-12-01T03:00:00.000Z');
    expect(formatRelativeDeadline('2026-12-01T05:00:00.000Z', 'zh', now)).toBe('2小时后');
    expect(formatRelativeDeadline('2026-12-01T05:00:00.000Z', 'th', now)).toBe('ในอีก 2 ชั่วโมง');
    expect(formatRelativeDeadline('2026-11-30T03:00:00.000Z', 'zh', now)).toBe('昨天');
  });

  it('formats numbers with the selected locale', () => {
    expect(formatNumber(1234567.89, 'zh')).toBe('1,234,567.89');
    expect(formatNumber(1234567.89, 'th')).toBe('1,234,567.89');
  });
});
