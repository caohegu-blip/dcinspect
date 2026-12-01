import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(serverDir);
const filterPath = join(serverDir, 'common', 'filters', 'exception.filter.ts');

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

function isValidationFactoryException(
  relativePath: string,
  name: string,
  node: ts.NewExpression,
): boolean {
  const args = node.arguments ?? [];
  return relativePath === 'server/common/validation.ts' &&
    name === 'BadRequestException' &&
    args.length === 1 &&
    ts.isIdentifier(args[0]) &&
    args[0].text === 'errors';
}

function inspectProductionSources(): { violations: string[]; runtimeKeys: Set<string> } {
  const violations: string[] = [];
  const runtimeKeys = new Set<string>();

  for (const path of productionFiles(serverDir)) {
    const sourceText = readFileSync(path, 'utf8');
    const source = ts.createSourceFile(path, sourceText, ts.ScriptTarget.Latest, true);
    const relativePath = path.slice(projectDir.length + 1).replaceAll('\\', '/');
    const isFilter = path === filterPath;
    const visit = (node: ts.Node): void => {
      if (isFilter && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.startsWith('errors.')) {
        runtimeKeys.add(node.text);
      }
      if (ts.isNewExpression(node)) {
        const name = leafName(node.expression, source);
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        if (name === 'LocalizedHttpException') {
          const keyNode = node.arguments?.[0];
          if (!keyNode || (!ts.isStringLiteral(keyNode) && !ts.isNoSubstitutionTemplateLiteral(keyNode))) {
            violations.push(`${relativePath}:${line} LocalizedHttpException key must be a string literal`);
          } else if (!keyNode.text.startsWith('errors.')) {
            violations.push(`${relativePath}:${line} invalid localized key ${keyNode.text}`);
          } else {
            runtimeKeys.add(keyNode.text);
          }
        } else if (name.endsWith('Exception') && !isValidationFactoryException(relativePath, name, node)) {
          const displayText = (node.arguments ?? [])
            .filter((argument): argument is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral => ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
            .map((argument) => argument.text)
            .find((value) => /[㐀-鿿฀-๿]/u.test(value));
          violations.push(`${relativePath}:${line} ${name} must be LocalizedHttpException${displayText ? ` (${displayText})` : ''}`);
        } else if (name === 'Error' && node.parent && ts.isThrowStatement(node.parent)) {
          const displayText = (node.arguments ?? [])
            .filter((argument): argument is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral => ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
            .map((argument) => argument.text)
            .find((value) => /[㐀-鿿฀-๿]/u.test(value));
          if (displayText) violations.push(`${relativePath}:${line} client-visible Error throw contains display text (${displayText})`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  return { violations, runtimeKeys };
}

describe('server localization source contract', () => {
  it('scans every production server source for stable exceptions with a precise framework whitelist', () => {
    const { violations, runtimeKeys } = inspectProductionSources();
    expect(readFileSync(filterPath, 'utf8')).not.toContain('FALLBACK_KEYS');
    expect(violations).toEqual([]);
    expect(runtimeKeys.size).toBeGreaterThan(0);
  });

  it('keeps every runtime errors key present, symmetric, and non-empty in Chinese and Thai', () => {
    const { runtimeKeys } = inspectProductionSources();
    const zh = JSON.parse(readFileSync(join(projectDir, 'shared', 'locales', 'zh', 'errors.json'), 'utf8')) as Record<string, unknown>;
    const th = JSON.parse(readFileSync(join(projectDir, 'shared', 'locales', 'th', 'errors.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(zh).sort()).toEqual(Object.keys(th).sort());
    for (const [key, value] of Object.entries(zh)) {
      expect(typeof value, `zh errors.${key}`).toBe('string');
      expect(typeof th[key], `th errors.${key}`).toBe('string');
      expect((value as string).trim(), `zh errors.${key}`).not.toBe('');
      expect((th[key] as string).trim(), `th errors.${key}`).not.toBe('');
    }
    for (const fullKey of runtimeKeys) {
      const key = fullKey.replace(/^errors\./, '');
      expect(zh, `${fullKey} missing in zh`).toHaveProperty(key);
      expect(th, `${fullKey} missing in th`).toHaveProperty(key);
    }
  });
});
