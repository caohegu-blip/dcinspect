import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

describe('personal assignment UI contract', () => {
  it('provides admin task reassignment and only offers execution to the current executor', () => {
    expect(source('api/tasks.ts')).toContain("`/api/tasks/${id}/reassign`");
    const list = source('pages/Tasks/index.tsx');
    expect(list).toContain('reassignTask(');
    expect(list).toContain('task.executorId === user?.id');
    const execute = source('pages/TaskExecute/index.tsx');
    expect(execute).toContain('task?.executorId !== profile?.id');
    expect(execute).toContain('httpStatus(loadError) === 403');
  });
  it('restricts exception handling to current handler and offers admin reassignment', () => {
    expect(source('api/exceptions.ts')).toContain("`/api/exceptions/${id}/reassign`");
    const page = source('pages/Exceptions/index.tsx');
    expect(page).toContain('reassignException(');
    expect(page).toContain('order.handlerId === user?.id');
    expect(page).toContain("open('reassign', order)");
    expect(page).toContain("next === 'reassign' ? ''");
    expect(page).toContain('setUsers([])');
  });
  it('marks old or inactive executor plans and requires an explicit enable action', () => {
    const plan = source('pages/Plans/index.tsx');
    expect(plan).toContain('listLocalUsers(');
    expect(plan).toContain('planNeedsAssignee');
    expect(plan).toContain('plan.executorId');
    expect(plan).not.toContain('enabled: true, executorId:');
    expect(source('pages/Plans/PlansFormDialog.tsx')).toContain('listLocalUsers()');
    expect(source('pages/Rooms/RoomsFormDialog.tsx')).toContain('listLocalUsers()');
  });
  it('does not clear an unavailable historical room owner during unrelated edits', () => {
    const room = source('pages/Rooms/RoomsFormDialog.tsx');
    expect(room).toContain('form.ownerId === initial.ownerId');
    expect(room).toContain('delete payload.ownerId');
  });
  it('flags unavailable task and exception assignees and shows user plan bindings', () => {
    expect(source('pages/Tasks/index.tsx')).toContain('taskNeedsReassign');
    expect(source('pages/Exceptions/index.tsx')).toContain('exceptionNeedsReassign');
    expect(source('pages/Users/index.tsx')).toContain('userPlanBindings');
  });
  it('provides symmetrical Chinese and Thai assignment labels', () => {
    const zh = JSON.parse(source('../../shared/locales/zh/ui.json')) as Record<string, string>;
    const th = JSON.parse(source('../../shared/locales/th/ui.json')) as Record<string, string>;
    for (const key of ['taskReassign', 'taskChooseExecutor', 'exceptionReassign', 'planNeedsAssignee']) {
      expect(zh[key], `zh/${key}`).toBeTruthy();
      expect(th[key], `th/${key}`).toBeTruthy();
    }
  });
});
