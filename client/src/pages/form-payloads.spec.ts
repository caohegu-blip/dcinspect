import { describe, expect, it } from 'vitest';
import {
  buildCheckItemCreatePayload,
  buildCheckItemUpdatePayload,
  buildPlanCreatePayload,
  buildPlanUpdatePayload,
  buildRoomCreatePayload,
  buildRoomUpdatePayload,
  buildTemplateCreatePayload,
  buildTemplateUpdatePayload,
} from './form-payloads';

describe('bilingual maintenance payloads', () => {
  it('requires both main room names on create and submits Thai owner snapshot', () => {
    expect(() => buildRoomCreatePayload({ code: 'R1', name: '主机房', nameTh: '' })).toThrow();
    expect(buildRoomCreatePayload({ code: 'R1', name: '主机房', nameTh: 'ห้องหลัก', ownerId: 'u1', ownerName: '张三', ownerNameTh: 'สมชาย' })).toMatchObject({
      name: '主机房', nameTh: 'ห้องหลัก', ownerNameTh: 'สมชาย',
    });
  });

  it('sends explicit room clears on update', () => {
    expect(buildRoomUpdatePayload({ code: 'R1', name: '主机房', nameTh: '', address: '', addressTh: '', ownerId: '', ownerName: '', ownerNameTh: '' })).toMatchObject({
      nameTh: null, address: null, addressTh: null, ownerId: null, ownerName: null, ownerNameTh: null,
    });
  });

  it('requires and submits all Thai check-item fields on create', () => {
    expect(() => buildCheckItemCreatePayload({ code: 'I1', name: '温度', nameTh: '', category: '环境' })).toThrow();
    expect(buildCheckItemCreatePayload({ code: 'I1', name: '温度', nameTh: 'อุณหภูมิ', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '18-27°C', standardTh: '18-27°C', method: '读数', methodTh: 'อ่านค่า' })).toMatchObject({
      nameTh: 'อุณหภูมิ', categoryTh: 'สภาพแวดล้อม', standardTh: '18-27°C', methodTh: 'อ่านค่า',
    });
  });

  it('sends explicit check-item clears on update', () => {
    expect(buildCheckItemUpdatePayload({ code: 'I1', name: '温度', nameTh: '', category: '环境', categoryTh: '', standard: '', standardTh: '', method: '', methodTh: '', unit: '', minValue: '', maxValue: '' })).toMatchObject({
      nameTh: null, categoryTh: null, standard: null, standardTh: null, method: null, methodTh: null,
      unit: null, minValue: null, maxValue: null,
    });
  });

  it('requires and submits both template names on create', () => {
    expect(() => buildTemplateCreatePayload({ name: '日检', nameTh: '', itemIds: ['i1'] })).toThrow();
    expect(buildTemplateCreatePayload({ name: '日检', nameTh: 'ตรวจรายวัน', description: '说明', descriptionTh: 'คำอธิบาย', itemIds: ['i1'] })).toMatchObject({ nameTh: 'ตรวจรายวัน', descriptionTh: 'คำอธิบาย' });
  });

  it('sends explicit template clears on update', () => {
    expect(buildTemplateUpdatePayload({ name: '日检', nameTh: '', description: '', descriptionTh: '', itemIds: ['i1'] })).toMatchObject({
      nameTh: null, description: null, descriptionTh: null,
    });
  });

  it('submits plan and executor snapshots in both languages on create', () => {
    const base = { name: '日检计划', nameTh: '', roomIds: ['r1'], templateId: 't1', cronExpression: '0 9 * * *', executorId: 'u1', executorName: '张三', executorNameTh: 'สมชาย', deadlineHours: 2 };
    expect(() => buildPlanCreatePayload(base)).toThrow();
    expect(buildPlanCreatePayload({ ...base, nameTh: 'แผนรายวัน' })).toMatchObject({ nameTh: 'แผนรายวัน', executorName: '张三', executorNameTh: 'สมชาย' });
  });

  it('sends explicit plan and executor Thai clears on update', () => {
    expect(buildPlanUpdatePayload({ name: '日检计划', nameTh: '', roomIds: ['r1'], templateId: 't1', cronExpression: '0 9 * * *', executorId: 'u1', executorName: '张三', executorNameTh: null, deadlineHours: 2 })).toMatchObject({
      nameTh: null, executorNameTh: null,
    });
  });
});
