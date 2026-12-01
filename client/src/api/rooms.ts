import { axiosForBackend } from './http';
import type {
  MachineRoom,
  RoomListResponse,
  SaveRoomRequest,
} from '@shared/api.interface';

type ClientSaveRoomRequest = Omit<SaveRoomRequest, 'nameTh'> & { nameTh?: string };

export async function listRooms(): Promise<MachineRoom[]> {
  const res = await axiosForBackend.get<RoomListResponse>('/api/rooms');
  return res.data.items;
}

export async function createRoom(payload: ClientSaveRoomRequest): Promise<MachineRoom> {
  const res = await axiosForBackend.post<MachineRoom>('/api/rooms', payload);
  return res.data;
}

export async function updateRoom(
  id: string,
  payload: Partial<SaveRoomRequest>,
): Promise<MachineRoom> {
  const res = await axiosForBackend.patch<MachineRoom>(`/api/rooms/${id}`, payload);
  return res.data;
}

export async function deleteRoom(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/rooms/${id}`);
}
