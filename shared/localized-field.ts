import type { SupportedLocale } from './locale';

export function localizedField(
  zh: string | null | undefined,
  th: string | null | undefined,
  language: SupportedLocale,
  emptyKey?: string,
): string {
  const primary = language === 'th' ? th : zh;
  const fallback = language === 'th' ? zh : th;
  const placeholder = emptyKey ?? (language === 'th' ? 'ไม่ได้กรอก' : '未填写');
  return primary?.trim() || fallback?.trim() || placeholder;
}
