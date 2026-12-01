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

function readLanguage(): SupportedLocale {
  if (typeof localStorage !== 'undefined') return normalizeLocale(localStorage.getItem(LANGUAGE_STORAGE_KEY));
  return 'zh';
}

function persistLanguage(language: SupportedLocale) {
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch { /* storage may be unavailable */ }
  if (typeof document !== 'undefined') document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=31536000; SameSite=Lax`;
}

void i18n.use(LanguageDetector).use(initReactI18next).init({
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
