import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JwtModule } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';

const originalSecret = process.env.DCINSPECT_JWT_SECRET;
const originalDataDirectory = process.env.DCINSPECT_DATA_DIR;
const temporaryDirectories: string[] = [];

function temporaryDirectory(prefix = 'dcinspect-jwt-'): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

function restoreEnvironment(): void {
  if (originalSecret === undefined) delete process.env.DCINSPECT_JWT_SECRET;
  else process.env.DCINSPECT_JWT_SECRET = originalSecret;
  if (originalDataDirectory === undefined) delete process.env.DCINSPECT_DATA_DIR;
  else process.env.DCINSPECT_DATA_DIR = originalDataDirectory;
}

afterEach(() => {
  restoreEnvironment();
  vi.resetModules();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

async function resolver(): Promise<() => string> {
  return (await import('./jwt-secret')).resolveJwtSecret;
}

describe('JWT secret resolution', () => {
  it('persists a cryptographically random secret across restarts', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory();
    process.env.DCINSPECT_DATA_DIR = directory;
    const resolveJwtSecret = await resolver();

    const first = resolveJwtSecret();
    vi.resetModules();
    const second = (await resolver())();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).toBe(first);
    expect(readFileSync(join(directory, 'jwt-secret'), 'utf8')).toBe(first);
  }, 15_000);

  it('generates different secrets for different installations', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const resolveJwtSecret = await resolver();
    process.env.DCINSPECT_DATA_DIR = temporaryDirectory('dcinspect-jwt-a-');
    const first = resolveJwtSecret();
    process.env.DCINSPECT_DATA_DIR = temporaryDirectory('dcinspect-jwt-b-');

    expect(resolveJwtSecret()).not.toBe(first);
  }, 15_000);

  it('uses an explicit environment secret without creating a local secret file', async () => {
    const directory = temporaryDirectory();
    process.env.DCINSPECT_DATA_DIR = directory;
    process.env.DCINSPECT_JWT_SECRET = 'explicit-deployment-secret';

    expect((await resolver())()).toBe('explicit-deployment-secret');
    expect(existsSync(join(directory, 'jwt-secret'))).toBe(false);
  });

  it('fails closed when an explicit environment secret is empty', async () => {
    process.env.DCINSPECT_DATA_DIR = temporaryDirectory();
    process.env.DCINSPECT_JWT_SECRET = '';
    const resolveJwtSecret = await resolver();

    expect(() => resolveJwtSecret()).toThrow(/empty/i);
  });

  it('ignores the generated secret and default runtime directory in git', () => {
    const ignore = readFileSync(join(process.cwd(), '.gitignore'), 'utf8');
    expect(ignore).toMatch(/^jwt-secret$/m);
    expect(ignore.includes('/dcinspect/')).toBe(true);
  });

  it.skipIf(process.platform !== 'win32')('rejects a Windows directory readable by Everyone', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory('dcinspect-jwt-world-readable-');
    process.env.DCINSPECT_DATA_DIR = directory;
    execFileSync('icacls', [directory, '/grant', '*S-1-1-0:(OI)(CI)R']);
    const resolveJwtSecret = await resolver();
    expect(() => resolveJwtSecret()).toThrow(/permission|acl|access/i);
  }, 20_000);

  it.skipIf(process.platform !== 'win32')('rejects an existing secret file readable by Everyone', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory('dcinspect-jwt-world-readable-file-');
    process.env.DCINSPECT_DATA_DIR = directory;
    const resolveJwtSecret = await resolver();
    resolveJwtSecret();
    execFileSync('icacls', [join(directory, 'jwt-secret'), '/grant', '*S-1-1-0:R']);
    expect(() => resolveJwtSecret()).toThrow(/permission|acl|access/i);
  }, 20_000);

  it('does not track a persisted signing secret in the git index', () => {
    const indexed = execFileSync('git', ['ls-files', '--cached', '-z'], { encoding: 'utf8' });
    expect(indexed.split(String.fromCharCode(0)).filter((path) => path === 'jwt-secret' || path.endsWith('/jwt-secret'))).toEqual([]);
  });

  it('fails closed for a corrupt persisted secret', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory();
    process.env.DCINSPECT_DATA_DIR = directory;
    writeFileSync(join(directory, 'jwt-secret'), 'not-a-valid-secret');
    const resolveJwtSecret = await resolver();

    expect(() => resolveJwtSecret()).toThrow(/invalid/i);
  });

  it('fails closed when the persisted secret path is not a regular file', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory();
    process.env.DCINSPECT_DATA_DIR = directory;
    mkdirSync(join(directory, 'jwt-secret'));
    const resolveJwtSecret = await resolver();

    expect(() => resolveJwtSecret()).toThrow(/regular file/i);
  });

  it('publishes one complete secret across concurrent processes', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory('dcinspect-jwt-concurrent-');
    const barrierDirectory = temporaryDirectory('dcinspect-jwt-barrier-');
    const goPath = join(barrierDirectory, 'go');
    const workerIds = ['1', '2', '3', '4'];
    const { DCINSPECT_JWT_SECRET: _ignored, ...baseEnvironment } = process.env;
    const children = workerIds.map((workerId) => {
      const child = spawn(process.execPath, [
        join(process.cwd(), 'node_modules', 'vitest', 'vitest.mjs'),
        'run',
        '--config',
        join(process.cwd(), 'vitest.config.ts'),
        'server/modules/auth/jwt-secret-worker.spec.ts',
      ], {
        cwd: process.cwd(),
        env: {
          ...baseEnvironment,
          DCINSPECT_JWT_WORKER_DATA_DIR: directory,
          DCINSPECT_JWT_WORKER_BARRIER_DIR: barrierDirectory,
          DCINSPECT_JWT_WORKER_ID: workerId,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on('data', (chunk) => { output += chunk.toString(); });
      child.stderr.on('data', (chunk) => { output += chunk.toString(); });
      const result = new Promise<{ status: number | null; output: string }>((resolveResult, reject) => {
        child.once('error', reject);
        child.once('exit', (status) => resolveResult({ status, output }));
      });
      return { child, result };
    });

    try {
      await new Promise<void>((resolveBarrier, reject) => {
        const deadline = Date.now() + 30_000;
        const check = () => {
          if (workerIds.every((workerId) => existsSync(join(barrierDirectory, `ready-${workerId}`)))) {
            resolveBarrier();
          } else if (Date.now() >= deadline) {
            reject(new Error('Timed out waiting for concurrent JWT secret workers.'));
          } else {
            setTimeout(check, 10);
          }
        };
        check();
      });
      writeFileSync(goPath, 'go');
      const results = await Promise.all(children.map(({ result }) => result));
      expect(results.map(({ status }) => status), results.map(({ output }) => output).join('\n')).toEqual([0, 0, 0, 0]);
      const digests = workerIds.map((workerId) => readFileSync(join(barrierDirectory, `result-${workerId}`), 'utf8'));
      expect(new Set(digests)).toHaveLength(1);
      expect(readFileSync(join(directory, 'jwt-secret'), 'utf8')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    } finally {
      if (!existsSync(goPath)) writeFileSync(goPath, 'go');
      for (const { child } of children) {
        if (child.exitCode === null) child.kill();
      }
    }
  }, 60_000);
});

describe('AuthModule JWT configuration', () => {
  it('defers key creation until Nest application initialization', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    const directory = temporaryDirectory('dcinspect-deferred-key-');
    process.env.DCINSPECT_DATA_DIR = join(directory, 'not-started');
    vi.resetModules();
    await import('./auth.module');
    expect(existsSync(join(directory, 'not-started'))).toBe(false);
  }, 15_000);
  it('does not use the known static development fallback', async () => {
    delete process.env.DCINSPECT_JWT_SECRET;
    process.env.DCINSPECT_DATA_DIR = temporaryDirectory();
    vi.resetModules();

    const { AuthModule } = await import('./auth.module');
    const imports = Reflect.getMetadata('imports', AuthModule) as Array<{
      module?: unknown;
      providers?: Array<{ provide?: unknown; useFactory?: () => Promise<{ secret?: string }> }>;
    }>;
    const jwtModule = imports.find((moduleImport) => moduleImport.module === JwtModule);
    const options = await jwtModule?.providers?.find((provider) => provider.provide === 'JWT_MODULE_OPTIONS')?.useFactory?.();

    expect(options?.secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(options?.secret).not.toBe('change-me-in-local-environment');
  }, 15_000);
});
