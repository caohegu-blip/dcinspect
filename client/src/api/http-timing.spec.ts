import { describe, expect, it } from 'vitest';
import { axiosForBackend } from './http';
import { changeLanguage, i18n } from '../i18n';

describe('axios language header timing', () => {
  it('uses current i18n language even when persisted language is stale', async () => {
    const storage = { getItem: () => 'zh', setItem: () => undefined, removeItem: () => undefined };
    (globalThis as any).localStorage = storage;
    await changeLanguage('th');
    let captured: any;
    await axiosForBackend.get('/language-test', { adapter: async (config) => { captured = config; return { data: {}, status: 200, statusText: 'OK', headers: {}, config }; } });
    expect(i18n.language).toBe('th');
    expect(captured.headers['Accept-Language']).toBe('th');
  });
});
