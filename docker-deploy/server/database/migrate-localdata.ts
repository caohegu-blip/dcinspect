import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, lstatSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import Database from 'better-sqlite3';
import { ensurePrivateDataDirectory } from './private-directory';

export interface MigrationSummary { schemaVersion: number; photos: number; tables: number }

function hashFile(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function counts(db: Database.Database): Map<string, number> {
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as Array<{ name: string }>;
  return new Map(names.map(({ name }) => [name, (db.prepare(`SELECT COUNT(*) AS count FROM "${name.replaceAll('"', '""')}"`).get() as { count: number }).count]));
}

function copyUploads(source: string, destination: string): number {
  ensurePrivateDataDirectory(destination);
  if (!existsSync(source)) return 0;
  let copied = 0;
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(destination, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Upload directory contains a symbolic link.');
    if (entry.isDirectory()) copied += copyUploads(from, to);
    else if (entry.isFile()) {
      copyFileSync(from, to);
      if (process.platform !== 'win32') chmodSync(to, 0o600);
      ensurePrivateDataDirectory(destination, to);
      if (hashFile(from) !== hashFile(to)) throw new Error('Copied photo checksum mismatch.');
      copied++;
    } else throw new Error('Upload directory contains an unsupported entry.');
  }
  return copied;
}

/** Copy an existing installation into a new, private directory without touching the source. */
export async function migrateLocalData(sourceDirectory: string, targetDirectory: string): Promise<MigrationSummary> {
  const source = resolve(sourceDirectory);
  const target = resolve(targetDirectory);
  if (target === source || target.startsWith(`${source}${sep}`)) throw new Error('Target must be outside the source directory.');
  if (existsSync(target)) throw new Error('Target data directory already exists; refusing to overwrite.');
  if (!existsSync(dirname(target))) throw new Error('Target parent directory does not exist.');
  const sourceDatabasePath = join(source, 'dcinspect.sqlite');
  const sourceSecretPath = join(source, 'jwt-secret');
  if (!existsSync(sourceDatabasePath)) throw new Error('Source database is missing.');
  if (!existsSync(sourceSecretPath) || !lstatSync(sourceSecretPath).isFile()) throw new Error('Source signing key is missing or invalid.');
  const key = readFileSync(sourceSecretPath);
  if (!/^[A-Za-z0-9_-]{43}$/.test(key.toString('utf8'))) throw new Error('Source signing key is invalid.');

  const staging = join(dirname(target), `.${basename(target)}-migrating-${randomUUID()}`);
  let sourceDb: Database.Database | undefined;
  let targetDb: Database.Database | undefined;
  try {
    ensurePrivateDataDirectory(staging);
    sourceDb = new Database(sourceDatabasePath, { readonly: true, fileMustExist: true });
    if (sourceDb.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('Source database integrity check failed.');
    const dataVersion = sourceDb.pragma('data_version', { simple: true }) as number;
    const sourceSchemaVersion = sourceDb.pragma('user_version', { simple: true }) as number;
    const sourceCounts = counts(sourceDb);
    const destinationDatabasePath = join(staging, 'dcinspect.sqlite');
    await sourceDb.backup(destinationDatabasePath);
    if (process.platform !== 'win32') chmodSync(destinationDatabasePath, 0o600);
    ensurePrivateDataDirectory(staging, destinationDatabasePath);

    const destinationKey = join(staging, 'jwt-secret');
    copyFileSync(sourceSecretPath, destinationKey);
    if (process.platform !== 'win32') chmodSync(destinationKey, 0o600);
    ensurePrivateDataDirectory(staging, destinationKey);
    if (hashFile(sourceSecretPath) !== hashFile(destinationKey)) throw new Error('Copied signing key checksum mismatch.');
    const photos = copyUploads(join(source, 'uploads'), join(staging, 'uploads'));
    targetDb = new Database(join(staging, 'dcinspect.sqlite'), { readonly: true, fileMustExist: true });
    if (targetDb.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('Target database integrity check failed.');
    if (targetDb.pragma('user_version', { simple: true }) !== sourceSchemaVersion) throw new Error('Database schema version mismatch.');
    if (JSON.stringify([...counts(targetDb)]) !== JSON.stringify([...sourceCounts])) throw new Error('Database table counts changed during copy.');
    if (sourceDb.pragma('data_version', { simple: true }) !== dataVersion) throw new Error('Source database changed during copy; stop the application and retry.');
    targetDb.close(); targetDb = undefined;
    sourceDb.close(); sourceDb = undefined;
    if (existsSync(target)) throw new Error('Target data directory appeared during copy; refusing to overwrite.');
    renameSync(staging, target);
    return { schemaVersion: sourceSchemaVersion, photos, tables: sourceCounts.size };
  } finally {
    targetDb?.close(); sourceDb?.close();
    if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
  }
}
