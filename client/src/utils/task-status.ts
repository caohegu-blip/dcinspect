export type TaskStatusTone = 'warning' | 'success' | 'danger';

export interface TaskStatusPresentation {
  labelKey: string;
  tone: TaskStatusTone;
  descriptionKey: string;
}

const PRESENTATIONS: Record<string, TaskStatusPresentation> = {
  pending: { labelKey: 'statusTaskPending', tone: 'warning', descriptionKey: 'taskPendingNote' },
  completed: { labelKey: 'statusTaskCompleted', tone: 'success', descriptionKey: 'taskCompletedNote' },
  overdue: { labelKey: 'statusTaskOverdue', tone: 'danger', descriptionKey: 'taskOverdueNote' },
};

export function getTaskStatusPresentation(status: string): TaskStatusPresentation {
  return PRESENTATIONS[status] ?? PRESENTATIONS.pending;
}
