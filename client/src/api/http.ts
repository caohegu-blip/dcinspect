import axios from 'axios';
import { normalizeLocale } from '@shared/locale';

export const SESSION_EVENT = 'dcinspect-auth-change';
export interface LocalProfile {
  id: string;
  name: string;
  username: string;
  employeeId: string;
  role: 'admin' | 'inspector';
}
export function clearSession() {
  localStorage.removeItem('dcinspect.accessToken');
  localStorage.removeItem('dcinspect.user');
  window.dispatchEvent(new Event(SESSION_EVENT));
}
export const axiosForBackend = axios.create({ baseURL: '/', timeout: 30000 });
axiosForBackend.interceptors.request.use((config) => {
  const token = localStorage.getItem('dcinspect.accessToken');
  const language = normalizeLocale(localStorage.getItem('dcinspect.language'));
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
    if (error.response?.status === 403) return '无操作权限，请联系管理员分配角色';
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join('；');
    if (typeof message === 'string') return message;
    if (!error.response) return '无法连接服务，请检查网络后重试';
  }
  return error instanceof Error ? error.message : '操作失败，请重试';
}
export async function listLocalUsers(): Promise<LocalProfile[]> {
  return (await axiosForBackend.get<LocalProfile[]>('/api/auth/users')).data;
}
