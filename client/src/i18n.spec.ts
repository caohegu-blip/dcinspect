import { describe, expect, it } from 'vitest';

const storage = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
};
(globalThis as any).document = { cookie: '' };

describe('frontend i18n', () => {
  it('waits for initialization and persists valid language changes', async () => {
    const { i18n, changeLanguage, i18nReady } = await import('./i18n');
    await i18nReady;
    expect(i18n.isInitialized).toBe(true);
    await changeLanguage('th-TH');
    expect(i18n.language).toBe('th');
    expect(storage.get('dcinspect.language')).toBe('th');
    expect((globalThis as any).document.cookie).toContain('lang=th');
    await changeLanguage('en-US');
    expect(i18n.language).toBe('zh');
    expect(storage.get('dcinspect.language')).toBe('zh');
  });
});

