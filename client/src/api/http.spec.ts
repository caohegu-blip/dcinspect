import { describe, expect, it } from 'vitest';
import { axiosForBackend } from './http';
import { changeLanguage } from '../i18n';

describe('axios language header', () => {
  it('adds Accept-Language from the current i18n language', async () => {
    (globalThis as any).localStorage = { getItem: () => 'zh', setItem: () => undefined };
    await changeLanguage('th');
    const config = await axiosForBackend.interceptors.request.handlers[0].fulfilled({ headers: {} } as any);
    expect(config.headers['Accept-Language']).toBe('th');
  });
});
