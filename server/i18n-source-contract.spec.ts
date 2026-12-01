import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(serverDir);
const modulesDir = join(serverDir, 'modules');
const filterPath = join(serverDir, 'common', 'filters', 'exception.filter.ts');
const businessExceptionNames = new Set([
  'BadRequestException',
  'ConflictException',
  'ForbiddenException',
  'HttpException',
  'NotFoundException',
  'UnauthorizedException',
  'BusinessException',
]);

function productionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return productionFiles(path);
    return extname(path) === '.ts' && !entry.name.endsWith('.spec.ts') ? [path] : [];
  });
}

function leafName(node: ts.Expression, source: ts.SourceFile): string {
  const text = node.getText(source);
  return text.slice(text.lastIndexOf('.') + 1);
}

describe('server localization source contract', () => {
  it('requires stable localized exceptions and forbids display-language business throws', () => {
    const violations: string[] = [];
    const localizedKeys = new Set<string>();

    for (const path of productionFiles(modulesDir)) {
      const sourceText = readFileSync(path, 'utf8');
      const source = ts.createSourceFile(path, sourceText, ts.ScriptTarget.Latest, true);
      const relativePath = path.slice(projectDir.length + 1).replaceAll('\\', '/');
      const visit = (node: ts.Node): void => {
        if (ts.isNewExpression(node)) {
          const name = leafName(node.expression, source);
          if (name === 'LocalizedHttpException') {
            const keyNode = node.arguments?.[0];
            if (!keyNode || (!ts.isStringLiteral(keyNode) && !ts.isNoSubstitutionTemplateLiteral(keyNode))) {
              violations.push(`${relativePath}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1} LocalizedHttpException key must be a string literal`);
            } else if (!keyNode.text.startsWith('errors.')) {
              violations.push(`${relativePath}:${source.getLineAndCharacterOfPosition(keyNode.getStart(source)).line + 1} invalid localized key ${keyNode.text}`);
            } else {
              localizedKeys.add(keyNode.text);
            }
          } else if (businessExceptionNames.has(name)) {
            const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
            const displayText = (node.arguments ?? [])
              .filter((argument): argument is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral => ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
              .map((argument) => argument.text)
              .find((value) => /[㐀-鿿฀-๿]/u.test(value));
            violations.push(`${relativePath}:${line} ${name} must be LocalizedHttpException${displayText ? ` (${displayText})` : ''}`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }

    expect(readFileSync(filterPath, 'utf8')).not.toContain('FALLBACK_KEYS');
    expect(violations).toEqual([]);
    expect(localizedKeys.size).toBeGreaterThan(0);
  });

  it('keeps every used errors key present, symmetric, and non-empty in Chinese and Thai', () => {
    const localizedKeys = new Set<string>();
    for (const path of productionFiles(modulesDir)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
      const visit = (node: ts.Node): void => {
        if (ts.isNewExpression(node) && leafName(node.expression, source) === 'LocalizedHttpException') {
          const keyNode = node.arguments?.[0];
          if (keyNode && (ts.isStringLiteral(keyNode) || ts.isNoSubstitutionTemplateLiteral(keyNode))) localizedKeys.add(keyNode.text);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }

    const zh = JSON.parse(readFileSync(join(projectDir, 'shared', 'locales', 'zh', 'errors.json'), 'utf8')) as Record<string, unknown>;
    const th = JSON.parse(readFileSync(join(projectDir, 'shared', 'locales', 'th', 'errors.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(zh).sort()).toEqual(Object.keys(th).sort());
    for (const [key, value] of Object.entries(zh)) {
      expect(typeof value, `zh errors.${key}`).toBe('string');
      expect(typeof th[key], `th errors.${key}`).toBe('string');
      expect((value as string).trim(), `zh errors.${key}`).not.toBe('');
      expect((th[key] as string).trim(), `th errors.${key}`).not.toBe('');
    }
    for (const fullKey of localizedKeys) {
      const key = fullKey.replace(/^errors\./, '');
      expect(zh, `${fullKey} missing in zh`).toHaveProperty(key);
      expect(th, `${fullKey} missing in th`).toHaveProperty(key);
    }
  });
});
