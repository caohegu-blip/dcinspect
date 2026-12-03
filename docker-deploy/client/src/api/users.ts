import { axiosForBackend } from './http';
import type { ManagedUser, CreateUserRequest, UpdateUserRequest, InitialPasswordResult, LoginResult, ChangePasswordRequest } from '@shared/api.interface';

export async function listManagedUsers(): Promise<ManagedUser[]> {
  return (await axiosForBackend.get<ManagedUser[]>('/api/users')).data;
}
export async function createManagedUser(payload: CreateUserRequest): Promise<{ user: ManagedUser } & InitialPasswordResult> {
  return (await axiosForBackend.post<{ user: ManagedUser } & InitialPasswordResult>('/api/users', payload)).data;
}
export async function updateManagedUser(id: string, payload: UpdateUserRequest): Promise<ManagedUser> {
  return (await axiosForBackend.patch<ManagedUser>(`/api/users/${id}`, payload)).data;
}
export async function resetManagedPassword(id: string): Promise<InitialPasswordResult> {
  return (await axiosForBackend.post<InitialPasswordResult>(`/api/users/${id}/reset-password`)).data;
}
export async function changeOwnPassword(payload: ChangePasswordRequest): Promise<LoginResult> {
  return (await axiosForBackend.post<LoginResult>('/api/auth/change-password', payload)).data;
}
