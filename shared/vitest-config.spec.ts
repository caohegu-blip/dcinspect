import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Windows-friendly test runner defaults', () => {
  it('uses one thread rather than spawning a fork for every test file', () => {
    const config = readFileSync(resolve(__dirname, '../vitest.config.ts'), 'utf8');
    expect(config).toMatch(/pool:\s*'threads'/);
    expect(config).toMatch(/maxWorkers:\s*1/);
  });
});
