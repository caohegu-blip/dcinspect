import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatCompactDate,
  formatDateTime,
  formatNumber,
  formatWeekday,
  statusTranslationKey,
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

  it('formats numbers with the selected locale', () => {
    expect(formatNumber(1234567.89, 'zh')).toBe('1,234,567.89');
    expect(formatNumber(1234567.89, 'th')).toBe('1,234,567.89');
  });

  it('maps business codes to translation keys rather than labels', () => {
    expect(statusTranslationKey('task', 'pending')).toBe('statusTaskPending');
    expect(statusTranslationKey('exception', 'closed')).toBe('statusExceptionClosed');
    expect(statusTranslationKey('photoMode', 'required')).toBe('photoModeRequired');
  });
});
