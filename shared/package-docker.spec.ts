import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

const packer = resolve(__dirname, '..', 'scripts', 'package-docker.mjs');
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })));

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'dcinspect-bundle-'));
  roots.push(root);
  const files: Record<string, string> = {
    'Dockerfile': 'FROM node:22\n', 'compose.yaml': 'services: {}\n', '.dockerignore': '.env\n',
    '.swcrc': '{}\n', 'package.json': '{"name":"test"}\n', 'package-lock.json': '{}\n',
    'README.md': 'Docker instructions\n', 'nest-cli.json': '{}\n',
    'postcss.config.js': 'module.exports = {};\n', 'tailwind.config.ts': 'export default {};\n',
    'tsconfig.app.json': '{}\n', 'tsconfig.json': '{}\n', 'tsconfig.node.json': '{}\n',
    'vite.config.ts': 'export default {};\n',
    'client/index.html': '<html></html>', 'client/public/favicon.svg': '<svg/>',
    'client/src/app.tsx': 'export const App = 1;',
    'client/src/api/reminder-settings.ts': 'export const reminder = 1;',
    'server/main.ts': 'export const main = 1;',
    'server/modules/patrol/task-reminders.service.ts': 'export const reminder = 1;',
    'server/capabilities/manifest.json': '{}',
    'shared/locales/zh/ui.json': '{"ok":true}', 'shared/cron.ts': 'export const cron = 1;',
    'scripts/bootstrap-admin.mjs': 'console.log("ok")',
    'client/src/app.spec.ts': 'test file', 'server/main.spec.ts': 'test file',
    'client/src/.env': 'SECRET', 'server/data.sqlite': 'SECRET', 'server/jwt-secret': 'SECRET',
    'client/public/uploads/photo.jpg': 'SECRET', 'shared/locales/zh/.env': 'SECRET',
    'scripts/other.mjs': 'excluded dev script',
  };
  for (const [name, content] of Object.entries(files)) {
    const dest = join(root, name);
    mkdirSync(resolve(dest, '..'), { recursive: true });
    writeFileSync(dest, content);
  }
  return root;
}

function pack(root: string): void {
  execFileSync(process.execPath, [packer, '--root', root], { stdio: 'pipe' });
}

describe('Docker deployment package', () => {
  it('keeps the checked-in deployment snapshot current with source', () => {
    expect(() => execFileSync(process.execPath, [packer, '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('copies runtime source and assets, omits tests and private files from folder and ZIP', () => {
    const root = fixture();
    pack(root);
    const zip = unzipSync(readFileSync(join(root, 'dcinspect-docker.zip')));
    for (const name of ['client/src/api/reminder-settings.ts', 'server/modules/patrol/task-reminders.service.ts', 'server/capabilities/manifest.json', 'shared/locales/zh/ui.json', 'scripts/bootstrap-admin.mjs']) {
      expect(readFileSync(join(root, 'docker-deploy', name))).toEqual(readFileSync(join(root, name)));
      expect(Buffer.from(zip[`docker-deploy/${name}`])).toEqual(readFileSync(join(root, name)));
    }
    for (const name of ['client/src/app.spec.ts', 'server/main.spec.ts', 'client/src/.env', 'server/data.sqlite', 'server/jwt-secret', 'client/public/uploads/photo.jpg', 'shared/locales/zh/.env', 'scripts/other.mjs']) {
      expect(existsSync(join(root, 'docker-deploy', name))).toBe(false);
      expect(zip[`docker-deploy/${name}`]).toBeUndefined();
    }
  });

  it('detects changed source without modifying a previously generated snapshot', () => {
    const root = fixture();
    pack(root);
    const zip = readFileSync(join(root, 'dcinspect-docker.zip'));
    writeFileSync(join(root, 'client/src/app.tsx'), 'export const App = 2;');
    expect(() => execFileSync(process.execPath, [packer, '--root', root, '--check'], { stdio: 'pipe' })).toThrow();
    expect(readFileSync(join(root, 'dcinspect-docker.zip'))).toEqual(zip);
    writeFileSync(join(root, 'client/src/app.tsx'), 'export const App = 1;');
    expect(() => execFileSync(process.execPath, [packer, '--root', root, '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('removes stale outputs and creates identical archives on repeat runs', () => {
    const root = fixture();
    pack(root);
    const first = readFileSync(join(root, 'dcinspect-docker.zip'));
    writeFileSync(join(root, 'docker-deploy', 'stale.ts'), 'old');
    pack(root);
    expect(existsSync(join(root, 'docker-deploy', 'stale.ts'))).toBe(false);
    expect(readFileSync(join(root, 'dcinspect-docker.zip'))).toEqual(first);
  });
});
