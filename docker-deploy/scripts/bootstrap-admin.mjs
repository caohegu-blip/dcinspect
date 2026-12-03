import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('An interactive terminal is required; piped secrets are not accepted.');
  process.exitCode = 1;
} else {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const nestCli = join(root, 'node_modules', '@nestjs', 'cli', 'bin', 'nest.js');
  const build = spawnSync(process.execPath, [nestCli, 'build'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) {
    process.exitCode = build.status ?? 1;
  } else {
    const cli = spawnSync(process.execPath, [join(root, 'dist', 'server', 'bootstrap-admin-cli.js')], {
      cwd: root,
      stdio: 'inherit',
    });
    process.exitCode = cli.status ?? 1;
  }
}
