import { describe, expect, it } from 'vitest';
import { localizedField } from './localized-field';

describe('localizedField default placeholders', () => {
  it('localizes an empty result without an explicit placeholder', () => {
    expect(localizedField('', '', 'zh')).toBe('未填写');
    expect(localizedField('', '', 'th')).toBe('ไม่ได้กรอก');
  });
});
