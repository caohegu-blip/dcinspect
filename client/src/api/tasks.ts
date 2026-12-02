import { axiosForBackend } from './http';
import type {
  CheckTask,
  GenerateTasksResponse,
  SubmitTaskRequest,
  TaskListResponse,
} from '@shared/api.interface';

export interface TaskListParams {
  status?: string;
  roomId?: string;
  submittedFrom?: string;
  submittedTo?: string;
  page: number;
  pageSize: number;
}

export async function listTasks(
  params: TaskListParams,
): Promise<TaskListResponse> {
  const query: Record<string, string | number> = {
    page: params.page,
    pageSize: params.pageSize,
  };
  if (params.status) query.status = params.status;
  if (params.roomId) query.roomId = params.roomId;
  if (params.submittedFrom) query.submittedFrom = params.submittedFrom;
  if (params.submittedTo) query.submittedTo = params.submittedTo;
  const res = await axiosForBackend.get<TaskListResponse>('/api/tasks', {
    params: query,
  });
  return res.data;
}

export async function getTask(id: string): Promise<CheckTask> {
  const res = await axiosForBackend.get<CheckTask>(`/api/tasks/${id}`);
  return res.data;
}

export async function submitTask(
  id: string,
  payload: SubmitTaskRequest,
): Promise<CheckTask> {
  const res = await axiosForBackend.post<CheckTask>(
    `/api/tasks/${id}/submit`,
    payload,
  );
  return res.data;
}

export async function generateTasksForPlan(planId: string): Promise<number> {
  const res = await axiosForBackend.post<GenerateTasksResponse>(
    `/api/tasks/generate/${planId}`,
  );
  return res.data.created;
}

export async function generateAllTasks(): Promise<number> {
  const res = await axiosForBackend.post<GenerateTasksResponse>(
    '/api/tasks/generate',
  );
  return res.data.created;
}

export async function reassignTask(id: string, executorId: string): Promise<CheckTask> {
  const res = await axiosForBackend.post<CheckTask>(`/api/tasks/${id}/reassign`, { executorId });
  return res.data;
}
