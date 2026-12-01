import { describe, expect, it } from 'vitest';
import { getTaskStatusPresentation } from './task-status';

describe('task status presentation', () => {
  it('maps workflow states to translation keys and visual tones', () => {
    expect(getTaskStatusPresentation('pending')).toEqual({ labelKey: 'statusTaskPending', tone: 'warning', descriptionKey: 'taskPendingNote' });
    expect(getTaskStatusPresentation('completed')).toEqual({ labelKey: 'statusTaskCompleted', tone: 'success', descriptionKey: 'taskCompletedNote' });
    expect(getTaskStatusPresentation('overdue')).toEqual({ labelKey: 'statusTaskOverdue', tone: 'danger', descriptionKey: 'taskOverdueNote' });
  });
});
