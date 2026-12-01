import { axiosForBackend } from './http';
import type {
  CheckPlan,
  PlanListResponse,
  SavePlanRequest,
} from '@shared/api.interface';

type ClientSavePlanRequest = Omit<SavePlanRequest, 'nameTh'> & { nameTh?: string };

export async function listPlans(): Promise<CheckPlan[]> {
  const res = await axiosForBackend.get<PlanListResponse>('/api/plans');
  return res.data.items;
}

export async function createPlan(payload: ClientSavePlanRequest): Promise<CheckPlan> {
  const res = await axiosForBackend.post<CheckPlan>('/api/plans', payload);
  return res.data;
}

export async function updatePlan(
  id: string,
  payload: Partial<SavePlanRequest>,
): Promise<CheckPlan> {
  const res = await axiosForBackend.patch<CheckPlan>(`/api/plans/${id}`, payload);
  return res.data;
}

export async function deletePlan(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/plans/${id}`);
}
