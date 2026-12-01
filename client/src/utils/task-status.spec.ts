import { describe, expect, it } from 'vitest';
import { getTaskStatusPresentation } from './task-status';

describe('task status presentation', () => {
  it('maps each workflow state to an accessible label and visual tone', () => {
    expect(getTaskStatusPresentation('pending')).toEqual({
      label: '待执行',
      tone: 'warning',
      description: '请在截止时间前完成巡检',
    });
    expect(getTaskStatusPresentation('completed')).toEqual({
      label: '已完成',
      tone: 'success',
      description: '巡检记录已提交',
    });
    expect(getTaskStatusPresentation('overdue')).toEqual({
      label: '已超时',
      tone: 'danger',
      description: '请尽快完成巡检并说明情况',
    });
  });
});
