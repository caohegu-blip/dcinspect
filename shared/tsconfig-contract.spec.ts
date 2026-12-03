import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = (name: string): Record<string, any> =>
  JSON.parse(readFileSync(resolve(__dirname, '..', name), 'utf8'));

describe('editor TypeScript project configuration', () => {
  it('references a composite server project so Nest decorators compile in the test runner', () => {
    expect(config('tsconfig.json').references).toEqual([{ path: './tsconfig.node.json' }]);
    expect(config('tsconfig.node.json').compilerOptions.composite).toBe(true);
  });

  it('uses Node types and ES2022 for client-side source-contract tests', () => {
    const options = config('tsconfig.app.json').compilerOptions;
    expect(options.types).toContain('node');
    expect(options.lib).toContain('ES2022');
  });

  it('provides SWC a non-empty base URL for Windows builds without reintroducing deprecated TypeScript baseUrl', () => {
    expect(config('.swcrc').jsc.baseUrl).toBe('.');
    expect(config('tsconfig.node.json').compilerOptions.baseUrl).toBeUndefined();
  });

  it('does not rely on deprecated baseUrl resolution', () => {
    expect(config('tsconfig.app.json').compilerOptions.baseUrl).toBeUndefined();
    expect(config('tsconfig.node.json').compilerOptions.baseUrl).toBeUndefined();
    for (const name of ['tsconfig.app.json', 'tsconfig.node.json']) {
      for (const targets of Object.values(config(name).compilerOptions.paths) as string[][]) {
        for (const target of targets) expect(target.startsWith('./')).toBe(true);
      }
    }
  });
});
