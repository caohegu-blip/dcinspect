import { join, resolve } from 'node:path';
import { defaultDataDirectory } from './database/database';
import { migrateLocalData } from './database/migrate-localdata';

export function legacyDataDirectory(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DCINSPECT_LEGACY_DATA_DIR !== undefined) {
    if (!env.DCINSPECT_LEGACY_DATA_DIR.trim()) throw new Error('DCINSPECT_LEGACY_DATA_DIR must not be empty.');
    return resolve(env.DCINSPECT_LEGACY_DATA_DIR);
  }
  if (!env.LOCALAPPDATA) throw new Error('Set DCINSPECT_LEGACY_DATA_DIR to the existing data directory.');
  return join(env.LOCALAPPDATA, 'dcinspect');
}

if (require.main === module) {
  void migrateLocalData(legacyDataDirectory(), defaultDataDirectory())
    .then(({ schemaVersion, photos, tables }) => {
      console.log(`Local data copied and verified: schema ${schemaVersion}, ${tables} tables, ${photos} uploads. The old data directory was not deleted.`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : 'Local data migration failed.');
      process.exitCode = 1;
    });
}
