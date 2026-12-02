import { axiosForBackend } from './http';
import type {
  CheckItemListResponse,
  CheckItemDef,
  CreateCheckItemRequest,
  UpdateCheckItemRequest,
} from '@shared/api.interface';

export async function listCheckItems(): Promise<CheckItemDef[]> {
  const res = await axiosForBackend.get<CheckItemListResponse>('/api/items');
  return res.data.items;
}

export async function createCheckItem(
  payload: CreateCheckItemRequest,
): Promise<CheckItemDef> {
  const res = await axiosForBackend.post<CheckItemDef>('/api/items', payload);
  return res.data;
}

export async function updateCheckItem(
  id: string,
  payload: UpdateCheckItemRequest,
): Promise<CheckItemDef> {
  const res = await axiosForBackend.patch<CheckItemDef>(`/api/items/${id}`, payload);
  return res.data;
}

export async function deleteCheckItem(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/items/${id}`);
}
