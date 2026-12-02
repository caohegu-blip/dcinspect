import { existsSync, writeFileSync } from 'node:fs';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from '../../database/database';
import { AuthService } from './auth.service';

const databasePath = process.env.DCINSPECT_SEED_WORKER_DB;
const barrierDirectory = process.env.DCINSPECT_SEED_BARRIER_DIR;
const workerId = process.env.DCINSPECT_SEED_WORKER_ID;

describe.skipIf(!databasePath || !barrierDirectory || !workerId)('patrol seed process worker', () => {
  it('seeds the shared SQLite file without startup conflicts', async () => {
    writeFileSync(`${barrierDirectory}/ready-${workerId}`, 'ready');
    const goPath = `${barrierDirectory}/go`;
    const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
    const deadline = Date.now() + 15_000;
    while (!existsSync(goPath)) {
      if (Date.now() >= deadline) throw new Error('Timed out waiting for seed concurrency barrier.');
      Atomics.wait(waitBuffer, 0, 0, 10);
    }

    const database = createLocalDatabase(databasePath!);
    try {
      await new AuthService(database.db, new JwtService({ secret: 'test-secret' })).ensurePatrolSeedData();
      expect(true).toBe(true);
    } finally {
      database.close();
    }
  });
});
