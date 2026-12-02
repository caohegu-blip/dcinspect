import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CreateUserRequest, ManagedUser, UpdateUserRequest } from '@shared/api.interface';
import { createPendingEdit, editConfirmationNames } from './pages/Users';
import { buildUserSavePayload, userFormValidationKey } from './pages/Users/UserFormDialog';

const source = (name: string) => readFileSync(resolve(__dirname, name), 'utf8');

const account = (nameTh: string | null): ManagedUser => ({
  id: 'user-1',
  username: 'inspector.one',
  employeeId: 'E-001',
  name: '旧姓名',
  nameTh,
  role: 'inspector',
  mustChangePassword: false,
  enabled: true,
});

const editForm = (nameTh: string): CreateUserRequest => ({
  username: 'inspector.one',
  employeeId: 'E-002',
  name: '新姓名',
  nameTh,
  role: 'admin',
});

describe('personal account frontend contract', () => {
  it('removes shared credential defaults and demo text from login and locales', () => {
    expect(source('pages/Login/index.tsx')).not.toMatch(/Admin123!|useState\('admin'\)|demoAccount|adminAccount|inspectorAccount/);
    for (const language of ['zh', 'th']) {
      expect(source(`../../shared/locales/${language}/ui.json`)).not.toMatch(/Admin123!|Inspector123!|demoAccount|adminAccount|inspectorAccount/);
      expect(source(`../../shared/locales/${language}/ui.json`)).toContain('bootstrap:admin');
    }
  });

  it('routes account administration and password change with forced change outside the business layout', () => {
    const app = source('app.tsx');
    expect(app).toContain('path="users"');
    expect(app).toContain('path="/account/password"');
    expect(app).toContain('sessionDestination(user, pathname)');
    expect(source('app/auth.tsx')).toContain('mustChangePassword');
    expect(app).toContain("user?.role !== 'admin'");
    expect(app).toContain('Navigate to={destination}');
  });

  it('requires Thai when editing an account that already has it but preserves historical omissions', () => {
    expect(userFormValidationKey(editForm(''), account('ชื่อเดิม'))).toBe('userFieldsRequired');
    expect(userFormValidationKey(editForm(''), account(null))).toBeNull();
    expect(userFormValidationKey(editForm(''), account(''))).toBeNull();
    expect(userFormValidationKey(editForm(''), null)).toBe('userFieldsRequired');

    expect(buildUserSavePayload(editForm(''), account(null))).toEqual<UpdateUserRequest>({
      employeeId: 'E-002',
      name: '新姓名',
      role: 'admin',
    });
  });

  it('uses localized form validation rather than native browser strings', () => {
    for (const page of ['pages/AccountPassword/index.tsx', 'pages/Users/UserFormDialog.tsx']) {
      expect(source(page)).toMatch(/<form\b[^>]*\bnoValidate\b/);
      expect(source(page)).toContain('localizedError(');
    }
  });

  it('preserves an edit payload and its updated bilingual name in an in-app confirmation', () => {
    const payload: UpdateUserRequest = {
      employeeId: 'E-002',
      name: '新姓名',
      nameTh: 'ชื่อใหม่',
      role: 'admin',
    };
    const pending = createPendingEdit(account('ชื่อเดิม'), payload);

    expect(pending.account.id).toBe('user-1');
    expect(pending.payload).toBe(payload);
    expect(editConfirmationNames(pending)).toEqual({ name: '新姓名', nameTh: 'ชื่อใหม่' });

    const users = source('pages/Users/index.tsx');
    expect(users).not.toContain('window.confirm');
    expect(users).toContain('pendingEdit !== null');
    expect(users).toContain('<LanguageSwitcher />');
  });

  it('uses an in-app localized confirmation modal for status changes and resets', () => {
    const users = source('pages/Users/index.tsx');
    expect(users).not.toMatch(/window\.confirm\(t\(account\.enabled/);
    expect(users).not.toMatch(/window\.confirm\(t\('userResetConfirm'/);
    expect(users).toContain('confirmAction !== null');
    expect(users).toContain('<LanguageSwitcher />');
    expect(source('pages/Users/UserFormDialog.tsx')).toContain('<LanguageSwitcher />');
    expect(users).toContain('userResetConfirm');
  });

  it('provides bilingual user management, temporary secret UI and responsive touch targets', () => {
    expect(existsSync(resolve(__dirname, 'pages/Users/index.tsx'))).toBe(true);
    expect(existsSync(resolve(__dirname, 'pages/AccountPassword/index.tsx'))).toBe(true);
    const users = source('pages/Users/index.tsx');
    expect(users).toContain('field(account.name, account.nameTh)');
    expect(users).toContain('initialPassword');
    expect(users).toContain('navigator.clipboard.writeText');
    expect(users).toContain("user?.role === 'admin'");
    expect(source('components/Layout.tsx')).toContain("to: '/users'");
    const css = source('index.css');
    expect(css).toMatch(/\.account-actions\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.account-actions\s+\.btn\s*\{[^}]*min-height:\s*36px/);
    expect(css).toMatch(/\.account-form\s*\{[^}]*minmax\(0, 1fr\)/);
    expect(css).toMatch(/@media \(max-width: 767px\)[^}]*\.account-form\s*\{\s*grid-template-columns:\s*1fr/);
  });
});
