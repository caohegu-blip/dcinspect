import type {
  CreateCheckItemRequest,
  CreatePlanRequest,
  CreateRoomRequest,
  CreateTemplateRequest,
  ExceptionLevel,
  ItemResultType,
  PhotoMode,
  UpdateCheckItemRequest,
  UpdatePlanRequest,
  UpdateRoomRequest,
  UpdateTemplateRequest,
} from '@shared/api.interface';

function required(value: string | undefined, field: string): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) throw new Error(`${field} required`);
  return trimmed;
}

function optional(value: string | null | undefined): string | undefined {
  return value?.trim() || undefined;
}

function clearable(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

export interface RoomFormValue {
  code: string; name: string; nameTh: string; address?: string; addressTh?: string;
  lat?: string; lng?: string; ownerId?: string; ownerName?: string; ownerNameTh?: string;
}
export type RoomMaintenancePayload =
  | { mode: 'create'; payload: CreateRoomRequest }
  | { mode: 'update'; payload: UpdateRoomRequest };

export function buildRoomCreatePayload(value: RoomFormValue): CreateRoomRequest {
  return {
    code: required(value.code, 'code'),
    name: required(value.name, 'name'),
    nameTh: required(value.nameTh, 'nameTh'),
    address: optional(value.address),
    addressTh: optional(value.addressTh),
    lat: optional(value.lat),
    lng: optional(value.lng),
    ownerId: optional(value.ownerId),
    ownerName: optional(value.ownerName),
    ownerNameTh: optional(value.ownerNameTh),
  };
}

export function buildRoomUpdatePayload(value: RoomFormValue): UpdateRoomRequest {
  return {
    code: required(value.code, 'code'),
    name: required(value.name, 'name'),
    nameTh: clearable(value.nameTh),
    address: clearable(value.address),
    addressTh: clearable(value.addressTh),
    lat: clearable(value.lat),
    lng: clearable(value.lng),
    ownerId: clearable(value.ownerId),
    ownerName: clearable(value.ownerName),
    ownerNameTh: clearable(value.ownerNameTh),
  };
}

export interface CheckItemFormValue {
  code: string; name: string; nameTh: string; category: string; categoryTh?: string;
  standard?: string; standardTh?: string; method?: string; methodTh?: string;
  resultType?: ItemResultType; unit?: string; minValue?: string; maxValue?: string;
  required?: boolean; photoMode?: PhotoMode; photoCount?: number; exceptionLevel?: ExceptionLevel; sort?: number;
}
export type CheckItemMaintenancePayload =
  | { mode: 'create'; payload: CreateCheckItemRequest }
  | { mode: 'update'; payload: UpdateCheckItemRequest };

function checkItemRequiredFields(value: CheckItemFormValue) {
  return {
    code: required(value.code, 'code'),
    name: required(value.name, 'name'),
    category: required(value.category, 'category'),
    resultType: value.resultType ?? 'normal_abnormal',
    required: value.required ?? true,
    photoMode: value.photoMode ?? 'none',
    photoCount: Math.max(1, Math.min(5, value.photoCount ?? 1)),
    exceptionLevel: value.exceptionLevel ?? 'normal',
    sort: value.sort ?? 0,
  };
}

export function buildCheckItemCreatePayload(value: CheckItemFormValue): CreateCheckItemRequest {
  const base = checkItemRequiredFields(value);
  return {
    ...base,
    nameTh: required(value.nameTh, 'nameTh'),
    categoryTh: optional(value.categoryTh),
    standard: optional(value.standard),
    standardTh: optional(value.standardTh),
    method: optional(value.method),
    methodTh: optional(value.methodTh),
    unit: optional(value.unit),
    minValue: base.resultType === 'value' ? optional(value.minValue) : undefined,
    maxValue: base.resultType === 'value' ? optional(value.maxValue) : undefined,
  };
}

export function buildCheckItemUpdatePayload(value: CheckItemFormValue): UpdateCheckItemRequest {
  const base = checkItemRequiredFields(value);
  return {
    ...base,
    nameTh: clearable(value.nameTh),
    categoryTh: clearable(value.categoryTh),
    standard: clearable(value.standard),
    standardTh: clearable(value.standardTh),
    method: clearable(value.method),
    methodTh: clearable(value.methodTh),
    unit: clearable(value.unit),
    minValue: base.resultType === 'value' ? clearable(value.minValue) : null,
    maxValue: base.resultType === 'value' ? clearable(value.maxValue) : null,
  };
}

export interface TemplateFormValue { name: string; nameTh: string; description?: string; descriptionTh?: string; itemIds: string[]; }
export type TemplateMaintenancePayload =
  | { mode: 'create'; payload: CreateTemplateRequest }
  | { mode: 'update'; payload: UpdateTemplateRequest };

export function buildTemplateCreatePayload(value: TemplateFormValue): CreateTemplateRequest {
  return {
    name: required(value.name, 'name'),
    nameTh: required(value.nameTh, 'nameTh'),
    description: optional(value.description),
    descriptionTh: optional(value.descriptionTh),
    itemIds: value.itemIds,
  };
}

export function buildTemplateUpdatePayload(value: TemplateFormValue): UpdateTemplateRequest {
  return {
    name: required(value.name, 'name'),
    nameTh: clearable(value.nameTh),
    description: clearable(value.description),
    descriptionTh: clearable(value.descriptionTh),
    itemIds: value.itemIds,
  };
}

export interface PlanFormValue {
  name: string; nameTh: string; roomIds: string[]; templateId: string; cronExpression: string;
  executorId: string; executorName: string; executorNameTh?: string | null; deadlineHours: number;
}
export type PlanMaintenancePayload =
  | { mode: 'create'; payload: CreatePlanRequest }
  | { mode: 'update'; payload: UpdatePlanRequest };

function planRequiredFields(value: PlanFormValue) {
  return {
    name: required(value.name, 'name'),
    roomIds: value.roomIds,
    templateId: required(value.templateId, 'templateId'),
    cronExpression: required(value.cronExpression, 'cronExpression'),
    executorId: required(value.executorId, 'executorId'),
    executorName: required(value.executorName, 'executorName'),
    deadlineHours: value.deadlineHours,
  };
}

export function buildPlanCreatePayload(value: PlanFormValue): CreatePlanRequest {
  return {
    ...planRequiredFields(value),
    nameTh: required(value.nameTh, 'nameTh'),
    executorNameTh: optional(value.executorNameTh),
  };
}

export function buildPlanUpdatePayload(value: PlanFormValue): UpdatePlanRequest {
  return {
    ...planRequiredFields(value),
    nameTh: clearable(value.nameTh),
    executorNameTh: clearable(value.executorNameTh),
  };
}
