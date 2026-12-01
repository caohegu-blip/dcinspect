import { describe, expect, it } from 'vitest';
import { localizedField } from './localized-field';

describe('localizedField business display', () => {
  it('switches between Chinese and Thai values', () => {
    expect(localizedField('主机房', 'ห้องหลัก', 'zh')).toBe('主机房');
    expect(localizedField('主机房', 'ห้องหลัก', 'th')).toBe('ห้องหลัก');
  });

  it('falls back between business languages before using the placeholder', () => {
    expect(localizedField('主机房', '', 'th')).toBe('主机房');
    expect(localizedField('', 'ห้องหลัก', 'zh')).toBe('ห้องหลัก');
  });

  it('localizes an empty result without an explicit placeholder', () => {
    expect(localizedField('', '', 'zh')).toBe('未填写');
    expect(localizedField('', '', 'th')).toBe('ไม่ได้กรอก');
  });
});
