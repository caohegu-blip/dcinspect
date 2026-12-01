export type SupportedLocale = 'zh' | 'th';

export function normalizeLocale(value?: string | null): SupportedLocale {
  const language = value?.toLowerCase().split(/[-_]/)[0];
  return language === 'th' ? 'th' : 'zh';
}
