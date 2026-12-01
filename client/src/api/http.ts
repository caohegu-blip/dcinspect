import axios from 'axios';
import { normalizeLocale } from '@shared/locale';
import type { LocalProfile } from '@shared/api.interface';
export type { LocalProfile } from '@shared/api.interface';
import { i18n } from '../i18n';

export const SESSION_EVENT = 'dcinspect-auth-change';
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
axiosForBackend.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401 && error.config?.url !== '/api/auth/login') clearSession();
  return Promise.reject(error);
});
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const message = responseData?.error?.message ?? responseData?.message;
    if (Array.isArray(message)) return message.join(i18n.t('messageSeparator', { ns: 'common' }));
    if (typeof message === 'string' && message.trim()) return message;
    if (error.response?.status === 403) return i18n.t('forbiddenError', { ns: 'common' });
    if (!error.response) return i18n.t('networkError', { ns: 'common' });
  }
  return error instanceof Error && error.message
    ? error.message
    : i18n.t('genericError', { ns: 'common' });
}
export async function listLocalUsers(): Promise<LocalProfile[]> {
  return (await axiosForBackend.get<LocalProfile[]>('/api/auth/users')).data;
}
