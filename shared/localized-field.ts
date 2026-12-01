import type { SupportedLocale } from './locale';

export function localizedField(
  zh: string | null | undefined,
  th: string | null | undefined,
  language: SupportedLocale,
  emptyKey = '未填写',
): string {
  const primary = language === 'th' ? th : zh;
  const fallback = language === 'th' ? zh : th;
  return primary?.trim() || fallback?.trim() || emptyKey;
}
