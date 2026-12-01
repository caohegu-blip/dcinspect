import { axiosForBackend } from './http';
import type {
  CheckTemplate,
  SaveTemplateRequest,
  TemplateListResponse,
} from '@shared/api.interface';

type ClientSaveTemplateRequest = Omit<SaveTemplateRequest, 'nameTh'> & { nameTh?: string };

export async function listTemplates(): Promise<CheckTemplate[]> {
  const res = await axiosForBackend.get<TemplateListResponse>('/api/templates');
  return res.data.items;
}

export async function getTemplate(id: string): Promise<CheckTemplate> {
  const res = await axiosForBackend.get<CheckTemplate>(`/api/templates/${id}`);
  return res.data;
}

export async function createTemplate(
  payload: ClientSaveTemplateRequest,
): Promise<CheckTemplate> {
  const res = await axiosForBackend.post<CheckTemplate>('/api/templates', payload);
  return res.data;
}

export async function updateTemplate(
  id: string,
  payload: Partial<SaveTemplateRequest>,
): Promise<CheckTemplate> {
  const res = await axiosForBackend.patch<CheckTemplate>(
    `/api/templates/${id}`,
    payload,
  );
  return res.data;
}

export async function deleteTemplate(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/templates/${id}`);
}
