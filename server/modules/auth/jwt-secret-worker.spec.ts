import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const dataDirectory = process.env.DCINSPECT_JWT_WORKER_DATA_DIR;
const barrierDirectory = process.env.DCINSPECT_JWT_WORKER_BARRIER_DIR;
const workerId = process.env.DCINSPECT_JWT_WORKER_ID;

describe.skipIf(!dataDirectory || !barrierDirectory || !workerId)('JWT secret process worker', () => {
  it('resolves the shared per-install secret', async () => {
    writeFileSync(resolve(barrierDirectory!, `ready-${workerId}`), 'ready');
    const goPath = resolve(barrierDirectory!, 'go');
    const waitBuffer = new Int32Array(new SharedArrayBuffer(4));
    const deadline = Date.now() + 20_000;
    while (!existsSync(goPath)) {
      if (Date.now() >= deadline) throw new Error('Timed out waiting for JWT secret barrier.');
      Atomics.wait(waitBuffer, 0, 0, 10);
    }

    delete process.env.DCINSPECT_JWT_SECRET;
    process.env.DCINSPECT_DATA_DIR = dataDirectory!;
    const { resolveJwtSecret } = await import('./jwt-secret');
    const digest = createHash('sha256').update(resolveJwtSecret()).digest('hex');
    writeFileSync(resolve(barrierDirectory!, `result-${workerId}`), digest);
  }, 30_000);
});
