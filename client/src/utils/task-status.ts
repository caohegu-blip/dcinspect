export type TaskStatusTone = 'warning' | 'success' | 'danger';

export interface TaskStatusPresentation {
  label: string;
  tone: TaskStatusTone;
  description: string;
}

const PRESENTATIONS: Record<string, TaskStatusPresentation> = {
  pending: {
    label: '待执行',
    tone: 'warning',
    description: '请在截止时间前完成巡检',
  },
  completed: {
    label: '已完成',
    tone: 'success',
    description: '巡检记录已提交',
  },
  overdue: {
    label: '已超时',
    tone: 'danger',
    description: '请尽快完成巡检并说明情况',
  },
};

export function getTaskStatusPresentation(status: string): TaskStatusPresentation {
  return PRESENTATIONS[status] ?? PRESENTATIONS.pending;
}
