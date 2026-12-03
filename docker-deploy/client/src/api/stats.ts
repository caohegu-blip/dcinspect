import { axiosForBackend } from './http';
import type { StatsResponse } from '@shared/api.interface';

export async function getStats(): Promise<StatsResponse> {
  const res = await axiosForBackend.get<StatsResponse>('/api/stats');
  return res.data;
}
