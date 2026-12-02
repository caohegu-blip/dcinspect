import axios from 'axios';
import { normalizeLocale } from '@shared/locale';
import type { LocalProfile, LoginResult } from '@shared/api.interface';
export type { LocalProfile } from '@shared/api.interface';
import { i18n } from '../i18n';

export const SESSION_EVENT = 'dcinspect-auth-change';
export function replaceSession(result: LoginResult) {
  localStorage.setItem('dcinspect.accessToken', result.accessToken);
  localStorage.setItem('dcinspect.user', JSON.stringify(result.user));
  window.dispatchEvent(new Event(SESSION_EVENT));
}
export function clearSession() {
  localStorage.removeItem('dcinspect.accessToken');
  localStorage.removeItem('dcinspect.user');
  window.dispatchEvent(new Event(SESSION_EVENT));
}
export const axiosForBackend = axios.create({ baseURL: '/', timeout: 30000 });
axiosForBackend.interceptors.request.use((config) => {
  const token = localStorage.getItem('dcinspect.accessToken');
  const language = normalizeLocale(i18n.language);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['Accept-Language'] = language;
  return config;
});
axiosForBackend.interceptors.response.use((response) => response, async (error) => {
  const requestToken = error.config?.headers?.Authorization;
  if (error.response?.status === 401 && error.config?.url !== '/api/auth/login'
    && typeof requestToken === 'string' && requestToken === `Bearer ${localStorage.getItem('dcinspect.accessToken')}`) {
    if (error.config?.url === '/api/auth/change-password') {
      // A wrong current password is also 401; /me distinguishes it from a revoked JWT.
      // The /me interceptor clears only the still-current token, preserving rotations.
      await axiosForBackend.get<LocalProfile>('/api/auth/me').catch(() => undefined);
    } else clearSession();
  }
  return Promise.reject(error);
});
export interface LocalizedError {
  readonly kind: 'localized-error';
  readonly key: string;
  readonly namespace: string;
  readonly values?: Record<string, unknown>;
}

export function localizedError(key: string, namespace = 'common', values?: Record<string, unknown>): LocalizedError {
  return { kind: 'localized-error', key, namespace, values };
}

function isLocalizedError(value: unknown): value is LocalizedError {
  return typeof value === 'object' && value !== null &&
    (value as LocalizedError).kind === 'localized-error' &&
    typeof (value as LocalizedError).key === 'string' &&
    typeof (value as LocalizedError).namespace === 'string';
}

function localizedErrorMessage(error: LocalizedError): string {
  return i18n.t(error.key, { ns: error.namespace, ...error.values });
}

function trustedEnvelopeMessage(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const headers = error.config?.headers;
  const requestLanguage = typeof headers?.get === 'function'
    ? headers.get('Accept-Language')
    : (headers as Record<string, unknown> | undefined)?.['Accept-Language'];
  if (typeof requestLanguage === 'string' && normalizeLocale(requestLanguage) !== normalizeLocale(i18n.language)) return undefined;
  const envelope = error.response?.data?.error;
  if (!envelope || typeof envelope !== 'object' || typeof envelope.code !== 'string' || typeof envelope.timestamp !== 'number') return undefined;
  return typeof envelope.message === 'string' && envelope.message.trim() ? envelope.message : undefined;
}

export function httpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function errorMessage(error: unknown, fallback?: LocalizedError): string {
  if (isLocalizedError(error)) return localizedErrorMessage(error);
  const backendMessage = trustedEnvelopeMessage(error);
  if (backendMessage) return backendMessage;
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403) return i18n.t('forbiddenError', { ns: 'common' });
    if (!error.response) return i18n.t('networkError', { ns: 'common' });
  }
  if (fallback) return localizedErrorMessage(fallback);
  return i18n.t('genericError', { ns: 'common' });
}
export async function listLocalUsers(): Promise<LocalProfile[]> {
  return (await axiosForBackend.get<LocalProfile[]>('/api/auth/users')).data;
}
