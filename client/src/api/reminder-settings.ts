import { axiosForBackend } from './http';

export interface ReminderSettings {
  source: 'page' | 'environment' | 'none';
  enabled: boolean;
  configured: boolean;
  webhookConfigured: boolean;
  publicUrl: string | null;
}

export interface SaveReminderSettings {
  enabled: boolean;
  publicUrl?: string;
  webhook?: string;
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  return (await axiosForBackend.get<ReminderSettings>('/api/reminder-settings')).data;
}

export async function saveReminderSettings(payload: SaveReminderSettings): Promise<ReminderSettings> {
  return (await axiosForBackend.put<ReminderSettings>('/api/reminder-settings', payload)).data;
}

export async function sendReminderTest(): Promise<void> {
  await axiosForBackend.post('/api/reminder-settings/test');
}
