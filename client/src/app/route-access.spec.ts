import { describe, expect, it } from 'vitest';
import { sessionDestination } from './auth';
import type { LocalProfile } from '@shared/api.interface';

const user: LocalProfile = { id: 'u', username: 'u', employeeId: 'e', name: '甲', nameTh: null, role: 'inspector', mustChangePassword: true };
describe('session business-route guard', () => {
  it.each(['/tasks', '/tasks/id/execute', '/exceptions', '/stats', '/rooms', '/items', '/templates', '/plans', '/users', '/'])('blocks forced-change sessions from %s', (route) => {
    expect(sessionDestination(user, route)).toBe('/account/password');
  });
  it('allows the password route and regular user business routes', () => {
    expect(sessionDestination(user, '/account/password')).toBeNull();
    expect(sessionDestination({ ...user, mustChangePassword: false }, '/tasks')).toBeNull();
    expect(sessionDestination(null, '/tasks')).toBe('/login');
  });
});
