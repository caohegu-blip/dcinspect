import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const CLIENT_SOURCE = join(process.cwd(), 'client', 'src');
const PLATFORM_IMPORT = /^\s*(?:import|export)\b[^\n]*?from\s+['"]@lark-apaas\//m;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

describe('local standalone frontend', () => {
  it('does not retain Feishu runtime or toolchain dependencies', () => {
    const files = [
      ...sourceFiles(CLIENT_SOURCE),
      join(process.cwd(), 'vite.config.ts'),
      join(process.cwd(), 'tsconfig.app.json'),
      join(process.cwd(), 'eslint.config.js'),
      join(process.cwd(), '.stylelintrc.js'),
    ];
    const dependencyPattern = /@lark-apaas|bytegoofy|(?:getDataloom|getDefaultBucketId)\b/;

    expect(files
      .filter((file) => dependencyPattern.test(readFileSync(file, 'utf8')))
      .map((file) => relative(process.cwd(), file)))
      .toEqual([]);
  });

  it('does not configure a Feishu module alias', () => {
    expect(readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8'))
      .not.toContain('@lark-apaas');
  });

  it('builds the frontend from the client application root', () => {
    const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

    expect(config).toContain("root: path.resolve(__dirname, 'client')");
    expect(config).toContain("outDir: path.resolve(__dirname, 'dist/client')");
    expect(readFileSync(join(process.cwd(), 'client/index.html'), 'utf8'))
      .toContain('src="/src/index.tsx"');
  });

  it('serves built frontend assets before the HTML fallback route', () => {
    expect(readFileSync(join(process.cwd(), 'server/main.ts'), 'utf8'))
      .toContain("app.useStaticAssets(join(process.cwd(), 'dist/client'))");
  });

  it('does not import the Feishu client toolkit from application source', () => {
    const directPlatformImports = sourceFiles(CLIENT_SOURCE)
      .filter((file) => PLATFORM_IMPORT.test(readFileSync(file, 'utf8')))
      .map((file) => relative(process.cwd(), file));

    expect(directPlatformImports).toEqual([]);
  });
});
