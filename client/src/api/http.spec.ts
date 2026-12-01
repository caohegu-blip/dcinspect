import { describe, expect, it } from 'vitest';
import { axiosForBackend, errorMessage, httpStatus, localizedError } from './http';
import { changeLanguage } from '../i18n';

describe('axios language header', () => {
  it('adds Accept-Language from the current i18n language', async () => {
    (globalThis as any).localStorage = { getItem: () => 'zh', setItem: () => undefined };
    await changeLanguage('th');
    const config = await axiosForBackend.interceptors.request.handlers[0].fulfilled({ headers: {} } as any);
    expect(config.headers['Accept-Language']).toBe('th');
  });
});

describe('error presentation', () => {
  it('accepts a localized message only from the trusted backend envelope', async () => {
    await changeLanguage('th');
    const envelope = { isAxiosError: true, response: { status: 403, data: { error: { code: 'FORBIDDEN', message: 'ข้อความจากเซิร์ฟเวอร์', timestamp: 1 } } } };
    expect(errorMessage(envelope)).toBe('ข้อความจากเซิร์ฟเวอร์');
  });

  it('does not expose top-level response messages or incomplete envelope lookalikes', async () => {
    await changeLanguage('th');
    expect(errorMessage({ isAxiosError: true, response: { status: 500, data: { message: 'SQL connection refused' } } })).toBe('ดำเนินการไม่สำเร็จ โปรดลองใหม่');
    expect(errorMessage({ isAxiosError: true, response: { status: 500, data: { error: { code: 'INTERNAL_ERROR', message: 'SQL connection refused' } } } })).toBe('ดำเนินการไม่สำเร็จ โปรดลองใหม่');
    expect(errorMessage(new Error('Canvas is tainted'))).toBe('ดำเนินการไม่สำเร็จ โปรดลองใหม่');
  });

  it('retranslates a stored translation key after language changes', async () => {
    const stored = localizedError('roomRequired', 'validation');
    await changeLanguage('zh');
    expect(errorMessage(stored)).toContain('机房');
    await changeLanguage('th');
    expect(errorMessage(stored)).toContain('ห้อง');
  });

  it('does not keep a trusted backend message after the UI language changes', async () => {
    const stored = {
      isAxiosError: true,
      config: { headers: { 'Accept-Language': 'zh' } },
      response: { status: 500, data: { error: { code: 'INTERNAL_ERROR', message: '服务器内部错误', timestamp: 1 } } },
    };
    await changeLanguage('zh');
    expect(errorMessage(stored)).toBe('服务器内部错误');
    await changeLanguage('th');
    expect(errorMessage(stored)).toBe('ดำเนินการไม่สำเร็จ โปรดลองใหม่');
  });

  it('uses a feature fallback for native failures without masking network or permission errors', async () => {
    await changeLanguage('th');
    const fallback = localizedError('photoUploadError', 'ui');
    expect(errorMessage(new Error('Image decode failed'), fallback)).toBe('อัปโหลดภาพลายน้ำไม่สำเร็จ โปรดลองใหม่');
    expect(errorMessage({ isAxiosError: true }, fallback)).toContain('ไม่สามารถเชื่อมต่อ');
    expect(errorMessage({ isAxiosError: true, response: { status: 403 } }, fallback)).toContain('ไม่มีสิทธิ์');
  });

  it('localizes network errors and exposes HTTP status without exposing payloads', async () => {
    await changeLanguage('th');
    const networkError = { isAxiosError: true };
    expect(errorMessage(networkError)).toContain('ไม่สามารถเชื่อมต่อ');
    expect(httpStatus({ isAxiosError: true, response: { status: 404 } })).toBe(404);
    expect(httpStatus(new Error('404'))).toBeUndefined();
  });
});
