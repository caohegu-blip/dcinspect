import { describe, expect, it } from 'vitest';

describe('i18n startup locale detection', () => {
  it('falls back from unavailable localStorage to cookie before navigator', async () => {
    const { resolveInitialLocale } = await import('./i18n');
    expect(resolveInitialLocale({ storage: null, cookie: 'foo=1; lang=th; theme=dark', navigatorLanguage: 'en-US' })).toBe('th');
    expect(resolveInitialLocale({ storage: null, cookie: '', navigatorLanguage: 'th-TH' })).toBe('th');
    expect(resolveInitialLocale({ storage: null, cookie: '', navigatorLanguage: 'en-US' })).toBe('zh');
  });

  it('ignores empty and unsupported localStorage values', async () => {
    const { resolveInitialLocale } = await import('./i18n');
    expect(resolveInitialLocale({ storage: '', cookie: 'lang=th', navigatorLanguage: 'en-US' })).toBe('th');
    expect(resolveInitialLocale({ storage: 'en-US', cookie: '', navigatorLanguage: 'th-TH' })).toBe('th');
  });
});
