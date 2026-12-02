import { axiosForBackend } from './http';
import type {
  AcceptExceptionRequest,
  DispatchExceptionRequest,
  ExceptionListResponse,
  ExceptionOrder,
  HandleExceptionRequest,
} from '@shared/api.interface';

export async function listExceptions(status?: string): Promise<ExceptionOrder[]> {
  const res = await axiosForBackend.get<ExceptionListResponse>('/api/exceptions', {
    params: status ? { status } : undefined,
  });
  return res.data.items;
}

export async function getException(id: string): Promise<ExceptionOrder> {
  const res = await axiosForBackend.get<ExceptionOrder>(`/api/exceptions/${id}`);
  return res.data;
}

export async function dispatchException(
  id: string,
  payload: DispatchExceptionRequest,
): Promise<ExceptionOrder> {
  const res = await axiosForBackend.post<ExceptionOrder>(
    `/api/exceptions/${id}/dispatch`,
    payload,
  );
  return res.data;
}

export async function handleException(
  id: string,
  payload: HandleExceptionRequest,
): Promise<ExceptionOrder> {
  const res = await axiosForBackend.post<ExceptionOrder>(
    `/api/exceptions/${id}/handle`,
    payload,
  );
  return res.data;
}

export async function acceptException(
  id: string,
  payload: AcceptExceptionRequest,
): Promise<ExceptionOrder> {
  const res = await axiosForBackend.post<ExceptionOrder>(
    `/api/exceptions/${id}/accept`,
    payload,
  );
  return res.data;
}

export async function reassignException(id: string, handlerId: string): Promise<ExceptionOrder> {
  const res = await axiosForBackend.post<ExceptionOrder>(`/api/exceptions/${id}/reassign`, { handlerId });
  return res.data;
}
