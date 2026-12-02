/* 前后端共享的类型写在这里 */

/* ===== 巡检系统扩展：基础配置 / 计划任务 / 异常闭环 / 统计 ===== */

export type ItemResultType = 'normal_abnormal' | 'value';
export type PhotoMode = 'none' | 'optional' | 'required';
export type ExceptionLevel = 'normal' | 'important' | 'urgent';
export type TaskStatus = 'pending' | 'completed' | 'overdue';
export type ExceptionStatus = 'open' | 'processing' | 'checking' | 'closed';

type ClearableUpdate<T, K extends keyof T> = Omit<Partial<T>, K> & {
  [P in K]?: T[P] | null;
};

export interface LocalProfile {
  id: string;
  name: string;
  nameTh?: string | null;
  username: string;
  employeeId: string;
  role: 'admin' | 'inspector';
  mustChangePassword: boolean;
}

export interface ManagedUser extends LocalProfile { enabled: boolean; }
export interface LoginResult { accessToken: string; user: LocalProfile; }
export interface CreateUserRequest { username: string; employeeId: string; name: string; nameTh: string; role: LocalProfile['role']; }
export type UpdateUserRequest = Partial<Pick<ManagedUser, 'employeeId' | 'name' | 'role' | 'enabled'>> & { nameTh?: string };
export interface InitialPasswordResult { initialPassword: string; }
export interface ChangePasswordRequest { currentPassword: string; newPassword: string; }

export interface MachineRoom {
  id: string;
  code: string;
  name: string;
  nameTh?: string | null;
  address: string | null;
  addressTh?: string | null;
  lat: string | null;
  lng: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerNameTh?: string | null;
  enabled: boolean;
  createdAt: string;
}
export interface RoomListResponse {
  items: MachineRoom[];
}
export interface CreateRoomRequest {
  code: string;
  name: string;
  nameTh: string;
  address?: string;
  addressTh?: string;
  lat?: string;
  lng?: string;
  ownerId?: string;
  ownerName?: string;
  ownerNameTh?: string;
  enabled?: boolean;
}
export type UpdateRoomRequest = ClearableUpdate<CreateRoomRequest,
  'nameTh' | 'address' | 'addressTh' | 'lat' | 'lng' | 'ownerId' | 'ownerName' | 'ownerNameTh'>;

export interface CheckItemDef {
  id: string;
  code: string;
  name: string;
  nameTh?: string | null;
  category: string;
  categoryTh?: string | null;
  standard: string | null;
  standardTh?: string | null;
  method: string | null;
  methodTh?: string | null;
  resultType: ItemResultType;
  unit: string | null;
  minValue: string | null;
  maxValue: string | null;
  required: boolean;
  photoMode: PhotoMode;
  photoCount: number;
  exceptionLevel: ExceptionLevel;
  sort: number;
  enabled: boolean;
}
export interface CheckItemListResponse {
  items: CheckItemDef[];
}
export interface CreateCheckItemRequest {
  code: string;
  name: string;
  nameTh: string;
  category: string;
  categoryTh?: string;
  standard?: string;
  standardTh?: string;
  method?: string;
  methodTh?: string;
  resultType: ItemResultType;
  unit?: string;
  minValue?: string;
  maxValue?: string;
  required: boolean;
  photoMode: PhotoMode;
  photoCount: number;
  exceptionLevel: ExceptionLevel;
  sort: number;
  enabled?: boolean;
}
export type UpdateCheckItemRequest = ClearableUpdate<CreateCheckItemRequest,
  'nameTh' | 'categoryTh' | 'standard' | 'standardTh' | 'method' | 'methodTh' | 'unit' | 'minValue' | 'maxValue'>;

export interface CheckTemplate {
  id: string;
  name: string;
  nameTh?: string | null;
  description: string | null;
  descriptionTh?: string | null;
  itemIds: string[];
  enabled: boolean;
  createdAt: string;
}
export interface TemplateListResponse {
  items: CheckTemplate[];
}
export interface CreateTemplateRequest {
  name: string;
  nameTh: string;
  description?: string;
  descriptionTh?: string;
  itemIds: string[];
  enabled?: boolean;
}
export type UpdateTemplateRequest = ClearableUpdate<CreateTemplateRequest,
  'nameTh' | 'description' | 'descriptionTh'>;

export interface CheckPlan {
  id: string;
  name: string;
  nameTh?: string | null;
  roomIds: string[];
  roomNames: string[];
  roomNamesTh?: (string | null)[];
  templateId: string;
  templateName: string;
  templateNameTh?: string | null;
  cronExpression: string;
  executorId: string;
  executorName: string;
  executorNameTh?: string | null;
  deadlineHours: number;
  enabled: boolean;
  createdAt: string;
}
export interface PlanListResponse {
  items: CheckPlan[];
}
export interface CreatePlanRequest {
  name: string;
  nameTh: string;
  roomIds: string[];
  templateId: string;
  cronExpression: string;
  executorId: string;
  executorName?: string;
  executorNameTh?: string;
  deadlineHours: number;
  enabled?: boolean;
}
export type UpdatePlanRequest = ClearableUpdate<CreatePlanRequest, 'nameTh' | 'executorNameTh'>;

export interface TaskCheckItem {
  itemId: string;
  name: string;
  nameTh?: string;
  category: string;
  categoryTh?: string;
  standard: string;
  standardTh?: string;
  method: string;
  methodTh?: string;
  unit: string;
  resultType: string;
  photoMode: string;
  photoCount: number;
  exceptionLevel: string;
  sort: number;
  result: string;
  value: string;
  description: string;
  photos: string[];
  remark: string;
}
export interface CheckTask {
  id: string;
  taskNo: string;
  planId: string | null;
  planName: string | null;
  planNameTh?: string | null;
  roomId: string | null;
  roomName: string | null;
  roomNameTh?: string | null;
  frequency: string | null;
  executorId: string;
  executorName: string | null;
  executorNameTh?: string | null;
  plannedDate: string;
  deadline: string;
  status: TaskStatus;
  items: TaskCheckItem[];
  submittedAt: string | null;
  createdAt: string;
}
export interface TaskListQuery {
  status?: string;
  roomId?: string;
  submittedFrom?: string;
  submittedTo?: string;
  page?: number;
  pageSize?: number;
}
export interface TaskListResponse {
  items: CheckTask[];
  total: number;
  page: number;
  pageSize: number;
}
export interface SubmitTaskRequest {
  items: TaskCheckItem[];
}
export interface ReassignTaskRequest {
  executorId: string;
}
export interface GenerateTasksResponse {
  created: number;
}
export interface PhotoViewResponse {
  url: string;
}

export interface ExceptionOrder {
  id: string;
  orderNo: string;
  taskId: string | null;
  taskNo: string | null;
  roomName: string | null;
  roomNameTh?: string | null;
  itemName: string | null;
  itemNameTh?: string | null;
  level: ExceptionLevel;
  description: string;
  photos: string[];
  reporterId: string;
  reporterName: string;
  reporterNameTh?: string | null;
  handlerId: string | null;
  handlerName: string | null;
  handlerNameTh?: string | null;
  handleNote: string | null;
  handlePhotos: string[];
  status: ExceptionStatus;
  acceptorId: string | null;
  acceptorName: string | null;
  acceptorNameTh?: string | null;
  acceptNote: string | null;
  closedAt: string | null;
  createdAt: string;
}
export interface ExceptionListResponse {
  items: ExceptionOrder[];
}
export interface DispatchExceptionRequest {
  handlerId: string;
  /** Legacy client fields are ignored; the server snapshots active user names from SQLite. */
  handlerName?: string;
  handlerNameTh?: string;
}
export interface ReassignExceptionRequest {
  handlerId: string;
}
export interface HandleExceptionRequest {
  handleNote: string;
  handlePhotos: string[];
}
export interface AcceptExceptionRequest {
  accepted: boolean;
  acceptNote?: string;
}

export interface StatsOverview {
  totalTasks: number;
  completedTasks: number;
  onTimeTasks: number;
  completionRate: number;
  onTimeRate: number;
  totalExceptions: number;
  closedExceptions: number;
  closureRate: number;
  avgHandleHours: number;
}
export interface StatsTrendPoint {
  date: string;
  tasks: number;
  completed: number;
  exceptions: number;
}
export interface RoomStat {
  roomId: string | null;
  roomName: string;
  roomNameTh?: string | null;
  tasks: number;
  completed: number;
  exceptions: number;
}
export interface StatsResponse {
  overview: StatsOverview;
  trend7: StatsTrendPoint[];
  trend30: StatsTrendPoint[];
  byRoom: RoomStat[];
}
