import { describe, expect, it } from 'vitest';
import {
  buildCheckItemPayload,
  buildPlanPayload,
  buildRoomPayload,
  buildTemplatePayload,
} from './form-payloads';

describe('bilingual maintenance payloads', () => {
  it('requires both main room names and submits Thai owner snapshot', () => {
    expect(() => buildRoomPayload({ code: 'R1', name: '主机房', nameTh: '' })).toThrow();
    expect(buildRoomPayload({ code: 'R1', name: '主机房', nameTh: '' }, false)).not.toHaveProperty('nameTh');
    expect(buildRoomPayload({ code: 'R1', name: '主机房', nameTh: 'ห้องหลัก', ownerId: 'u1', ownerName: '张三', ownerNameTh: 'สมชาย' })).toMatchObject({
      name: '主机房', nameTh: 'ห้องหลัก', ownerNameTh: 'สมชาย',
    });
  });

  it('submits all Thai check-item fields', () => {
    expect(() => buildCheckItemPayload({ code: 'I1', name: '温度', nameTh: '', category: '环境' })).toThrow();
    expect(buildCheckItemPayload({ code: 'I1', name: '温度', nameTh: '', category: '环境' }, false)).not.toHaveProperty('nameTh');
    expect(buildCheckItemPayload({ code: 'I1', name: '温度', nameTh: 'อุณหภูมิ', category: '环境', categoryTh: 'สภาพแวดล้อม', standard: '18-27°C', standardTh: '18-27°C', method: '读数', methodTh: 'อ่านค่า' })).toMatchObject({
      nameTh: 'อุณหภูมิ', categoryTh: 'สภาพแวดล้อม', standardTh: '18-27°C', methodTh: 'อ่านค่า',
    });
  });

  it('requires and submits both template names', () => {
    expect(() => buildTemplatePayload({ name: '日检', nameTh: '', itemIds: ['i1'] })).toThrow();
    expect(buildTemplatePayload({ name: '日检', nameTh: '', itemIds: ['i1'] }, false)).not.toHaveProperty('nameTh');
    expect(buildTemplatePayload({ name: '日检', nameTh: 'ตรวจรายวัน', description: '说明', descriptionTh: 'คำอธิบาย', itemIds: ['i1'] })).toMatchObject({ nameTh: 'ตรวจรายวัน', descriptionTh: 'คำอธิบาย' });
  });

  it('submits plan and executor snapshots in both languages', () => {
    const base = { name: '日检计划', nameTh: '', roomIds: ['r1'], templateId: 't1', cronExpression: '0 9 * * *', executorId: 'u1', executorName: '张三', executorNameTh: 'สมชาย', deadlineHours: 2 };
    expect(() => buildPlanPayload(base)).toThrow();
    expect(buildPlanPayload(base, false)).not.toHaveProperty('nameTh');
    expect(buildPlanPayload({ ...base, nameTh: 'แผนรายวัน' })).toMatchObject({ nameTh: 'แผนรายวัน', executorName: '张三', executorNameTh: 'สมชาย' });
  });
});
