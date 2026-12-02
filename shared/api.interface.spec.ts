import { describe, expect, it } from 'vitest';
import type {
  AcceptExceptionRequest, CheckItemDef, CheckPlan, CheckTask, CheckTemplate,
  CreateCheckItemRequest, CreatePlanRequest, CreateRoomRequest, CreateTemplateRequest,
  DispatchExceptionRequest, ExceptionOrder, LocalProfile, MachineRoom, TaskCheckItem,
  UpdateCheckItemRequest, UpdatePlanRequest, UpdateRoomRequest, UpdateTemplateRequest,
} from '@shared/api.interface';

describe('bilingual API contracts', () => {
  it('exposes Thai fields and distinct create/update master-data contracts', () => {
    const user: LocalProfile = { id: 'u', name: '张', nameTh: 'จาง', username: 'u', employeeId: '1', role: 'admin', mustChangePassword: false };
    const room: MachineRoom = { id: 'r', code: 'R', name: '机房', nameTh: 'ห้อง', address: null, addressTh: null, lat: null, lng: null, ownerId: null, ownerName: null, ownerNameTh: null, enabled: true, createdAt: '' };
    const createRoom: CreateRoomRequest = { code: 'R', name: '机房', nameTh: 'ห้อง', ownerNameTh: 'เจ้าของ' };
    const updateRoom: UpdateRoomRequest = { nameTh: null, ownerNameTh: null };
    const item: CheckItemDef = { id: 'i', code: 'I', name: '电源', nameTh: 'ไฟฟ้า', category: '电气', categoryTh: 'ไฟฟ้า', standard: null, standardTh: null, method: null, methodTh: null, resultType: 'normal_abnormal', unit: null, minValue: null, maxValue: null, required: false, photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1, enabled: true };
    const createItem: CreateCheckItemRequest = { code: 'I', name: '电源', nameTh: 'ไฟฟ้า', category: '电气', categoryTh: 'ไฟฟ้า', resultType: 'normal_abnormal', required: false, photoMode: 'none', photoCount: 0, exceptionLevel: 'normal', sort: 1 };
    const updateItem: UpdateCheckItemRequest = { nameTh: null, standardTh: null };
    const template: CheckTemplate = { id: 't', name: '模板', nameTh: 'แม่แบบ', description: null, descriptionTh: null, itemIds: [], enabled: true, createdAt: '' };
    const createTemplate: CreateTemplateRequest = { name: '模板', nameTh: 'แม่แบบ', descriptionTh: 'คำอธิบาย', itemIds: [] };
    const updateTemplate: UpdateTemplateRequest = { nameTh: null, descriptionTh: null };
    const plan: CheckPlan = { id: 'p', name: '计划', nameTh: 'แผน', roomIds: [], roomNames: [], templateId: 't', templateName: '模板', templateNameTh: 'แม่แบบ', cronExpression: '* * * * *', executorId: 'u', executorName: '张', executorNameTh: 'จาง', deadlineHours: 1, enabled: true, createdAt: '' };
    const createPlan: CreatePlanRequest = { name: '计划', nameTh: 'แผน', roomIds: [], templateId: 't', cronExpression: '* * * * *', executorId: 'u', executorName: '张', executorNameTh: 'จาง', deadlineHours: 1 };
    const updatePlan: UpdatePlanRequest = { nameTh: null, executorNameTh: null };
    const taskItem: TaskCheckItem = { itemId: 'i', name: '电源', nameTh: 'ไฟฟ้า', category: '电气', categoryTh: 'ไฟฟ้า', standard: '', standardTh: '', method: '', methodTh: '', unit: '', resultType: '', photoMode: '', photoCount: 0, exceptionLevel: '', sort: 1, result: '', value: '', description: '', photos: [], remark: '' };
    const task: CheckTask = { id: 't', taskNo: 'T', planId: null, planName: null, planNameTh: null, roomId: null, roomName: null, roomNameTh: null, frequency: null, executorId: 'u', executorName: null, executorNameTh: null, plannedDate: '', deadline: '', status: 'pending', items: [taskItem], submittedAt: null, createdAt: '' };
    const exception: ExceptionOrder = { id: 'e', orderNo: 'E', taskId: null, taskNo: null, roomName: null, roomNameTh: null, itemName: null, itemNameTh: null, level: 'normal', description: '', photos: [], reporterId: 'u', reporterName: '张', reporterNameTh: 'จาง', handlerId: null, handlerName: null, handlerNameTh: null, handleNote: null, handlePhotos: [], status: 'open', acceptorId: null, acceptorName: null, acceptorNameTh: null, acceptNote: null, closedAt: null, createdAt: '' };
    const dispatch: DispatchExceptionRequest = { handlerId: 'u', handlerName: '张', handlerNameTh: 'จาง' };
    const accept: AcceptExceptionRequest = { accepted: true };
    expect([
      user, room, createRoom, updateRoom, item, createItem, updateItem, template,
      createTemplate, updateTemplate, plan, createPlan, updatePlan, task, exception, dispatch, accept,
    ]).toHaveLength(17);
  });
});
