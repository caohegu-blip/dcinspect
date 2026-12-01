import { describe, expect, it } from 'vitest';
import { axiosForBackend, errorMessage } from './http';
import { changeLanguage } from '../i18n';

describe('axios language header', () => {
  it('adds Accept-Language from the current i18n language', async () => {
    (globalThis as any).localStorage = { getItem: () => 'zh', setItem: () => undefined };
    await changeLanguage('th');
    const config = await axiosForBackend.interceptors.request.handlers[0].fulfilled({ headers: {} } as any);
    expect(config.headers['Accept-Language']).toBe('th');
  });

  it('prefers a localized backend message over frontend fallbacks', async () => {
    await changeLanguage('th');
    expect(errorMessage({ isAxiosError: true, response: { status: 403, data: { error: { code: 'FORBIDDEN', message: 'ข้อความจากเซิร์ฟเวอร์' } } } })).toBe('ข้อความจากเซิร์ฟเวอร์');
  });

  it('localizes network errors in the active language', async () => {
    await changeLanguage('th');
    expect(errorMessage({ isAxiosError: true })).toContain('ไม่สามารถเชื่อมต่อ');
  });
});
