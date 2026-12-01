import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { normalizeLocale, type SupportedLocale } from '@shared/locale';
import zhCommon from '@shared/locales/zh/common.json';
import zhUi from '@shared/locales/zh/ui.json';
import zhValidation from '@shared/locales/zh/validation.json';
import zhErrors from '@shared/locales/zh/errors.json';
import thCommon from '@shared/locales/th/common.json';
import thUi from '@shared/locales/th/ui.json';
import thValidation from '@shared/locales/th/validation.json';
import thErrors from '@shared/locales/th/errors.json';

export const LANGUAGE_STORAGE_KEY = 'dcinspect.language';
export const LANGUAGE_COOKIE = 'lang';

const resources = {
  zh: { common: zhCommon, ui: zhUi, validation: zhValidation, errors: zhErrors },
  th: { common: thCommon, ui: thUi, validation: thValidation, errors: thErrors },
};

export interface LocaleDetectionInput {
  storage?: string | null;
  cookie?: string;
  navigatorLanguage?: string | null;
}

function validLocale(value?: string | null): SupportedLocale | undefined {
  if (!value?.trim()) return undefined;
  const normalized = normalizeLocale(value);
  const base = value.toLowerCase().split(/[-_]/)[0];
  return base === 'zh' || base === 'th' ? normalized : undefined;
}

function cookieLanguage(cookie: string): string | undefined {
  return cookie.split(';').map((part) => part.trim().split('='))
    .find(([key]) => key === LANGUAGE_COOKIE)?.[1];
}

export function resolveInitialLocale(input: LocaleDetectionInput): SupportedLocale {
  return validLocale(input.storage) ?? validLocale(cookieLanguage(input.cookie ?? '')) ?? validLocale(input.navigatorLanguage) ?? 'zh';
}

function readLanguage(): SupportedLocale {
  let storage: string | null = null;
  try { storage = typeof localStorage === 'undefined' ? null : localStorage.getItem(LANGUAGE_STORAGE_KEY); } catch { storage = null; }
  return resolveInitialLocale({ storage, cookie: typeof document === 'undefined' ? '' : document.cookie, navigatorLanguage: typeof navigator === 'undefined' ? null : navigator.language });
}

function persistLanguage(language: SupportedLocale) {
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch { /* storage may be unavailable */ }
  if (typeof document !== 'undefined') document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=31536000; SameSite=Lax`;
}

export const i18nReady = i18n.use(LanguageDetector).use(initReactI18next).init({
  resources,
  lng: readLanguage(),
  fallbackLng: 'zh',
  supportedLngs: ['zh', 'th'],
  ns: ['common', 'ui', 'validation', 'errors'],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  detection: { order: ['localStorage', 'cookie', 'navigator'], lookupLocalStorage: LANGUAGE_STORAGE_KEY, lookupCookie: LANGUAGE_COOKIE, caches: [] },
});

export async function changeLanguage(language: string) {
  const normalized = normalizeLocale(language);
  await i18n.changeLanguage(normalized);
  persistLanguage(normalized);
}

export { i18n };
export default i18n;
