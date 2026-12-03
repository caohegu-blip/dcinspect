import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'dcinspect-copy-')); roots.push(root);
  const source = join(root, 'old'); mkdirSync(source);
  const sqlite = new Database(join(source, 'dcinspect.sqlite'));
  sqlite.pragma('journal_mode = WAL');
  sqlite.exec('CREATE TABLE records (id TEXT PRIMARY KEY, value TEXT); INSERT INTO records VALUES (\'row-1\', \'from-wal\'); PRAGMA user_version = 4;');
  const uploads = join(source, 'uploads'); mkdirSync(uploads);
  writeFileSync(join(uploads, 'photo.png'), Buffer.from([137, 80, 78, 71]));
  const key = 'A'.repeat(43); writeFileSync(join(source, 'jwt-secret'), key);
  return { root, source, target: join(root, 'localdata'), sqlite, key };
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

describe('non-destructive localdata migration', () => {
  it('has a repeatable migration CLI for the same runtime data directory', () => {
    const packageJson = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(packageJson.scripts['migrate:localdata'] ?? '').toContain('migrate-localdata-cli');
  });
  it('backs up uncheckpointed WAL rows and copies the signing key and uploads', async () => {
    const f = fixture();
    try {
      const { migrateLocalData } = await import('./migrate-localdata');
      const summary = await migrateLocalData(f.source, f.target);
      expect(summary.photos).toBe(1);
      expect(readFileSync(join(f.target, 'jwt-secret'), 'utf8')).toBe(f.key);
      expect(readFileSync(join(f.target, 'uploads', 'photo.png'))).toEqual(Buffer.from([137, 80, 78, 71]));
      const copied = new Database(join(f.target, 'dcinspect.sqlite'), { readonly: true });
      expect(copied.prepare('SELECT value FROM records WHERE id = ?').get('row-1')).toEqual({ value: 'from-wal' });
      expect(copied.pragma('user_version', { simple: true })).toBe(4);
      expect(copied.pragma('quick_check', { simple: true })).toBe('ok');
      copied.close();
      expect(f.sqlite.prepare('SELECT COUNT(*) AS count FROM records').get()).toEqual({ count: 1 });
      expect(existsSync(join(f.source, 'jwt-secret'))).toBe(true);
    } finally { f.sqlite.close(); }
  }, 30_000);
  it.skipIf(process.platform === 'win32')('restricts copies of publicly readable old files', async () => {
    const f = fixture();
    try {
      for (const name of ['dcinspect.sqlite', 'jwt-secret']) chmodSync(join(f.source, name), 0o644);
      chmodSync(join(f.source, 'uploads', 'photo.png'), 0o644);
      const { migrateLocalData } = await import('./migrate-localdata');
      await migrateLocalData(f.source, f.target);
      for (const name of ['dcinspect.sqlite', 'jwt-secret', 'uploads/photo.png']) {
        expect(statSync(join(f.target, name)).mode & 0o077).toBe(0);
        expect(statSync(join(f.source, name)).mode & 0o077).not.toBe(0);
      }
    } finally { f.sqlite.close(); }
  });
  it('does not overwrite an existing target or delete the old data', async () => {
    const f = fixture();
    try {
      mkdirSync(f.target); writeFileSync(join(f.target, 'keep.txt'), 'untouched');
      const { migrateLocalData } = await import('./migrate-localdata');
      await expect(migrateLocalData(f.source, f.target)).rejects.toThrow(/exist/i);
      expect(readFileSync(join(f.target, 'keep.txt'), 'utf8')).toBe('untouched');
      expect(f.sqlite.prepare('SELECT COUNT(*) AS count FROM records').get()).toEqual({ count: 1 });
      expect(readdirSync(f.root).filter((name) => name.includes('migrating'))).toEqual([]);
    } finally { f.sqlite.close(); }
  });
  it('fails without the old signing key instead of creating a new session identity', async () => {
    const f = fixture();
    try {
      rmSync(join(f.source, 'jwt-secret'));
      const { migrateLocalData } = await import('./migrate-localdata');
      await expect(migrateLocalData(f.source, f.target)).rejects.toThrow(/signing|secret|key/i);
      expect(existsSync(f.target)).toBe(false);
    } finally { f.sqlite.close(); }
  });
});
