import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (name: string) => readFileSync(resolve(__dirname, name), 'utf8');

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
