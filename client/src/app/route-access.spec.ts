import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sessionDestination, safeTaskReturnPath } from './auth';
import type { LocalProfile } from '@shared/api.interface';

const user: LocalProfile = { id: 'u', username: 'u', employeeId: 'e', name: '甲', nameTh: null, role: 'inspector', mustChangePassword: true };
describe('session business-route guard', () => {
  it.each(['/tasks', '/tasks/id/execute', '/exceptions', '/stats', '/rooms', '/items', '/templates', '/plans', '/users', '/reminder-settings', '/'])('blocks forced-change sessions from %s', (route) => {
    expect(sessionDestination(user, route)).toBe('/account/password');
  });
  it('allows the password route and regular user business routes', () => {
    expect(sessionDestination(user, '/account/password')).toBeNull();
    expect(sessionDestination({ ...user, mustChangePassword: false }, '/tasks')).toBeNull();
    expect(sessionDestination(null, '/tasks')).toBe('/login');
  });
  it('accepts only internal task execution return paths', () => {
    expect(safeTaskReturnPath('/tasks/abc/execute')).toBe('/tasks/abc/execute');
    expect(safeTaskReturnPath('//evil.invalid')).toBe('/tasks');
    expect(safeTaskReturnPath('https://evil.invalid/tasks/abc/execute')).toBe('/tasks');
    expect(safeTaskReturnPath('/tasks/abc/execute?next=https://evil.invalid')).toBe('/tasks');
    expect(safeTaskReturnPath(undefined)).toBe('/tasks');
  });
  it('protects the reminder settings route and hides its navigation from inspectors', () => {
    const routes = readFileSync(resolve(process.cwd(), 'client/src/app.tsx'), 'utf8');
    const layout = readFileSync(resolve(process.cwd(), 'client/src/components/Layout.tsx'), 'utf8');
    expect(routes).toContain('path="reminder-settings" element={<AdminOnly><ReminderSettingsPage /></AdminOnly>}');
    expect(layout).toContain("to: '/reminder-settings'");
    expect(layout).toContain("link.to !== '/reminder-settings' || user?.role === 'admin'");
    const page = readFileSync(resolve(process.cwd(), 'client/src/pages/ReminderSettings/index.tsx'), 'utf8');
    expect(page).toContain('className="max-w-4xl mx-auto"');
  });
});
