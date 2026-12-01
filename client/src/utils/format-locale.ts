import type { SupportedLocale } from '@shared/locale';

const LOCALES: Record<SupportedLocale, string> = { zh: 'zh-CN', th: 'th-TH' };
const TIME_ZONE = 'Asia/Bangkok';

export function browserLocale(language: string): string {
  return language === 'th' ? LOCALES.th : LOCALES.zh;
}

export function supportedLanguage(language: string): SupportedLocale {
  return language === 'th' ? 'th' : 'zh';
}

export function bilingualPriorityClass(language: SupportedLocale): string {
  return language === 'th' ? 'thai-first' : '';
}

export function formatDateTime(value: Date | string, language: SupportedLocale): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(value));
}

export function formatShortDateTime(value: Date | string, language: SupportedLocale): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: TIME_ZONE,
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(value));
}

export function formatCompactDate(value: Date | string, language: SupportedLocale): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: TIME_ZONE, month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}

export function formatDate(value: Date | string, language: SupportedLocale): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}

export function formatWeekday(value: Date | string, language: SupportedLocale): string {
  return new Intl.DateTimeFormat(LOCALES[language], { timeZone: TIME_ZONE, weekday: 'long' }).format(new Date(value));
}

export function formatNumber(value: number, language: SupportedLocale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(LOCALES[language], options).format(value);
}

export function statusTranslationKey(domain: 'task' | 'exception' | 'photoMode' | 'level' | 'resultType' | 'frequency', value: string): string {
  const prefix: Record<typeof domain, string> = {
    task: 'statusTask', exception: 'statusException', photoMode: 'photoMode',
    level: 'level', resultType: 'resultType', frequency: 'frequency',
  };
  return `${prefix[domain]}${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

export function watermarkDate(value: Date, language: SupportedLocale): string {
  const parts = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return language === 'th'
    ? `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`
    : `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}
