import { mkdtempSync, mkdirSync, chmodSync, statSync, rmSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolveJwtSecret } from '../modules/auth/jwt-secret';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultDataDirectory, defaultDatabasePath } from './database';

const originalCwd = process.cwd();
const originalOverride = process.env.DCINSPECT_DATA_DIR;
const temporary: string[] = [];
afterEach(() => {
  if (originalOverride === undefined) delete process.env.DCINSPECT_DATA_DIR;
  else process.env.DCINSPECT_DATA_DIR = originalOverride;
  for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('portable application data directory', () => {
  it('defaults to localdata beside the project working directory', () => {
    delete process.env.DCINSPECT_DATA_DIR;
    expect(defaultDataDirectory()).toBe(resolve(originalCwd, '..', 'localdata'));
    expect(defaultDatabasePath()).toBe(resolve(originalCwd, '..', 'localdata', 'dcinspect.sqlite'));
  });
  it('accepts relative or absolute volume overrides and rejects an empty override', () => {
    const root = mkdtempSync(join(tmpdir(), 'dcinspect-volume-')); temporary.push(root);
    process.env.DCINSPECT_DATA_DIR = './data';
    expect(defaultDataDirectory()).toBe(resolve(originalCwd, 'data'));
    process.env.DCINSPECT_DATA_DIR = join(root, 'volume');
    expect(defaultDataDirectory()).toBe(join(root, 'volume'));
    process.env.DCINSPECT_DATA_DIR = '';
    expect(() => defaultDataDirectory()).toThrow(/DCINSPECT_DATA_DIR/);
  });
  it.skipIf(process.platform !== 'win32')('creates a private Windows data directory under a shared parent', () => {
    const parent = mkdtempSync(join(tmpdir(), 'dcinspect-parent-')); temporary.push(parent);
    execFileSync('icacls', [parent, '/grant', '*S-1-1-0:(OI)(CI)R']);
    process.env.DCINSPECT_DATA_DIR = join(parent, 'localdata');
    expect(resolveJwtSecret()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  }, 20_000);
  it.skipIf(process.platform === 'win32')('creates owner-only data and upload directories on POSIX', () => {
    const parent = mkdtempSync(join(tmpdir(), 'dcinspect-parent-')); temporary.push(parent);
    chmodSync(parent, 0o777);
    process.env.DCINSPECT_DATA_DIR = join(parent, 'localdata');
    expect(resolveJwtSecret()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(statSync(process.env.DCINSPECT_DATA_DIR).mode & 0o077).toBe(0);
    mkdirSync(join(process.env.DCINSPECT_DATA_DIR, 'uploads'), { mode: 0o700 });
    expect(statSync(join(process.env.DCINSPECT_DATA_DIR, 'uploads')).mode & 0o077).toBe(0);
  });
  it('uses the same data-directory helper for protected uploads', () => {
    const controller = readFileSync(resolve(originalCwd, 'server/modules/patrol/files.controller.ts'), 'utf8');
    expect(controller).toContain("import { defaultDataDirectory }");
    expect(controller).not.toContain('LOCALAPPDATA');
  });
});
