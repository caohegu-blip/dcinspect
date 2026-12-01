import { describe, expect, it } from 'vitest';

describe('frontend i18n', () => {
  it('initializes with supported resources and persists language changes', async () => {
    const { i18n, changeLanguage } = await import('./i18n');
    expect(['zh', 'th']).toContain(i18n.language);
    await changeLanguage('th');
    expect(i18n.language).toBe('th');
  });
});
