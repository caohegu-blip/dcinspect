import type {
  ExceptionLevel,
  ItemResultType,
  PhotoMode,
  SaveCheckItemRequest,
  SavePlanRequest,
  SaveRoomRequest,
  SaveTemplateRequest,
} from '@shared/api.interface';

function required(value: string | undefined, field: string): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) throw new Error(`${field} required`);
  return trimmed;
}

export interface RoomFormValue {
  code: string; name: string; nameTh: string; address?: string; addressTh?: string;
  lat?: string; lng?: string; ownerId?: string; ownerName?: string; ownerNameTh?: string;
}
export type RoomMaintenancePayload = Omit<SaveRoomRequest, 'nameTh'> & { nameTh?: string };
export function buildRoomPayload(value: RoomFormValue, requireThai = true): RoomMaintenancePayload {
  const nameTh = value.nameTh?.trim() ?? '';
  if (requireThai && !nameTh) throw new Error('nameTh required');
  return {
    code: required(value.code, 'code'), name: required(value.name, 'name'), ...(nameTh ? { nameTh } : {}),
    address: value.address?.trim() || undefined, addressTh: value.addressTh?.trim() || undefined,
    lat: value.lat?.trim() || undefined, lng: value.lng?.trim() || undefined,
    ownerId: value.ownerId || undefined, ownerName: value.ownerName?.trim() || undefined, ownerNameTh: value.ownerNameTh?.trim() || undefined,
  };
}

export interface CheckItemFormValue {
  code: string; name: string; nameTh: string; category: string; categoryTh?: string;
  standard?: string; standardTh?: string; method?: string; methodTh?: string;
  resultType?: ItemResultType; unit?: string; minValue?: string; maxValue?: string;
  required?: boolean; photoMode?: PhotoMode; photoCount?: number; exceptionLevel?: ExceptionLevel; sort?: number;
}
export type CheckItemMaintenancePayload = Omit<SaveCheckItemRequest, 'nameTh'> & { nameTh?: string };
export function buildCheckItemPayload(value: CheckItemFormValue, requireThai = true): CheckItemMaintenancePayload {
  const resultType = value.resultType ?? 'normal_abnormal';
  const nameTh = value.nameTh?.trim() ?? '';
  if (requireThai && !nameTh) throw new Error('nameTh required');
  return {
    code: required(value.code, 'code'), name: required(value.name, 'name'), ...(nameTh ? { nameTh } : {}),
    category: required(value.category, 'category'), categoryTh: value.categoryTh?.trim() || undefined,
    standard: value.standard?.trim() || undefined, standardTh: value.standardTh?.trim() || undefined,
    method: value.method?.trim() || undefined, methodTh: value.methodTh?.trim() || undefined,
    resultType, unit: value.unit?.trim() || undefined,
    minValue: resultType === 'value' ? value.minValue?.trim() || undefined : undefined,
    maxValue: resultType === 'value' ? value.maxValue?.trim() || undefined : undefined,
    required: value.required ?? true, photoMode: value.photoMode ?? 'none',
    photoCount: Math.max(1, Math.min(5, value.photoCount ?? 1)), exceptionLevel: value.exceptionLevel ?? 'normal', sort: value.sort ?? 0,
  };
}

export interface TemplateFormValue { name: string; nameTh: string; description?: string; descriptionTh?: string; itemIds: string[]; }
export type TemplateMaintenancePayload = Omit<SaveTemplateRequest, 'nameTh'> & { nameTh?: string };
export function buildTemplatePayload(value: TemplateFormValue, requireThai = true): TemplateMaintenancePayload {
  const nameTh = value.nameTh?.trim() ?? '';
  if (requireThai && !nameTh) throw new Error('nameTh required');
  return { name: required(value.name, 'name'), ...(nameTh ? { nameTh } : {}), description: value.description?.trim() || undefined, descriptionTh: value.descriptionTh?.trim() || undefined, itemIds: value.itemIds };
}

export interface PlanFormValue {
  name: string; nameTh: string; roomIds: string[]; templateId: string; cronExpression: string;
  executorId: string; executorName: string; executorNameTh?: string | null; deadlineHours: number;
}
export type PlanMaintenancePayload = Omit<SavePlanRequest, 'nameTh'> & { nameTh?: string };
export function buildPlanPayload(value: PlanFormValue, requireThai = true): PlanMaintenancePayload {
  const nameTh = value.nameTh?.trim() ?? '';
  if (requireThai && !nameTh) throw new Error('nameTh required');
  return {
    name: required(value.name, 'name'), ...(nameTh ? { nameTh } : {}), roomIds: value.roomIds,
    templateId: required(value.templateId, 'templateId'), cronExpression: required(value.cronExpression, 'cronExpression'),
    executorId: required(value.executorId, 'executorId'), executorName: required(value.executorName, 'executorName'),
    executorNameTh: value.executorNameTh?.trim() || undefined, deadlineHours: value.deadlineHours,
  };
}
