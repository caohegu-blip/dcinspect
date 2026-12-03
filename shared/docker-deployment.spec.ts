import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (name: string): string => readFileSync(resolve(__dirname, '..', name), 'utf8');

describe('portable Docker deployment', () => {
  it('builds both applications and runs as a non-root user with a mounted private data path', () => {
    const dockerfile = source('Dockerfile');
    expect(dockerfile).toContain('npm ci');
    expect(dockerfile).toContain('npm run build');
    expect(dockerfile).toContain('USER node');
    expect(dockerfile).toContain('DCINSPECT_DATA_DIR=/data');
    expect(dockerfile).toContain('SERVER_HOST=0.0.0.0');
  });

  it('persists application data and does not expose the container database as a host file', () => {
    const compose = source('compose.yaml');
    expect(compose).toContain('dcinspect_data:/data');
    expect(compose).toContain('0.0.0.0:12000:3000');
  });

  it('keeps local data and secrets out of the build context and documents interactive bootstrap', () => {
    const ignore = source('.dockerignore');
    expect(ignore).toContain('.env');
    expect(ignore).toContain('node_modules');
    expect(ignore).toContain('localdata');
    expect(source('README.md')).toContain('docker compose run --rm app node dist/server/bootstrap-admin-cli.js');
  });

  it('passes optional reminder credentials and public app URL from deployment environment', () => {
    const compose = source('compose.yaml');
    expect(compose).toContain('FEISHU_TASK_WEBHOOK_URL: ${FEISHU_TASK_WEBHOOK_URL:-}');
    expect(compose).toContain('DCINSPECT_PUBLIC_URL: ${DCINSPECT_PUBLIC_URL:-}');
    expect(source('README.md')).toContain('FEISHU_TASK_WEBHOOK_URL');
  });
});
