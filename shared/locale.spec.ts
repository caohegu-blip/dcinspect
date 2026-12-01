import { describe, expect, it } from 'vitest';
import { normalizeLocale, type SupportedLocale } from './locale';

describe('normalizeLocale', () => {
  it.each([
    ['zh-CN', 'zh'],
    ['zh', 'zh'],
    ['th-TH', 'th'],
    ['th', 'th'],
    ['en-US', 'zh'],
    ['fr', 'zh'],
    [undefined, 'zh'],
  ])('%s normalizes to %s', (input, expected) => {
    expect(normalizeLocale(input)).toBe(expected as SupportedLocale);
  });
});

describe('localizedField', () => {
  it('prefers the current language and falls back to the other language', async () => {
    const { localizedField } = await import('./localized-field');
    expect(localizedField('中文', 'ไทย', 'th')).toBe('ไทย');
    expect(localizedField('中文', '', 'th')).toBe('中文');
    expect(localizedField('', 'ไทย', 'zh')).toBe('ไทย');
    expect(localizedField('', '', 'zh')).toBe('未填写');
    expect(localizedField('', '', 'th', 'ยังไม่ได้กรอก')).toBe('ยังไม่ได้กรอก');
  });
});
