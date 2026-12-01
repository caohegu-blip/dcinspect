import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(__dirname);
const CJK_THAI = /[฀-๿㐀-鿿]/;
const ALLOWED_BUSINESS_DEFAULTS = new Set(['环境', '目视']);
const BILINGUAL_PROPERTIES = /\.(?:name|nameTh|roomName|planName|executorName|itemName|reporterName|handlerName|acceptorName|address|standard|method|category)$/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = resolve(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

function insideConsole(node: ts.Node): boolean {
  for (let current: ts.Node | undefined = node; current; current = current.parent) {
    if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression) && current.expression.expression.getText() === 'console') return true;
  }
  return false;
}

function lineOf(source: ts.SourceFile, node: ts.Node): number {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

describe('frontend localization source contract', () => {
  it('contains no fixed Chinese or Thai UI literals outside translations', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(ROOT)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        let text: string | undefined;
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node)) text = node.text.trim();
        else if (ts.isTemplateExpression(node)) text = node.getText(source);
        if (text && CJK_THAI.test(text) && !ALLOWED_BUSINESS_DEFAULTS.has(text) && !insideConsole(node)) {
          violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, node)}: ${text}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('routes visible bilingual entity fields through the centralized field helper', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(resolve(ROOT, 'pages'))) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
          const expression = node.expression;
          const centralized = ts.isCallExpression(expression) && expression.expression.getText(source).endsWith('field');
          if (!centralized && BILINGUAL_PROPERTIES.test(expression.getText(source))) {
            violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, node)}: ${expression.getText(source)}`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('does not branch directly on language in pages', () => {
    const violations = sourceFiles(resolve(ROOT, 'pages')).filter((path) => /(?:language|locale|i18n\.language).*?(?:===|startsWith).*?['"]th/.test(readFileSync(path, 'utf8')));
    expect(violations).toEqual([]);
  });
});

describe('review error-state source contract', () => {
  it('stores structured errors or translation keys instead of rendered messages', () => {
    const paths = [
      'pages/Login/index.tsx', 'pages/Stats/index.tsx', 'pages/Exceptions/index.tsx',
      'pages/Rooms/RoomsFormDialog.tsx', 'pages/CheckItems/CheckItemsFormDialog.tsx',
      'pages/Templates/TemplatesFormDialog.tsx', 'pages/Plans/PlansFormDialog.tsx',
    ];
    for (const relative of paths) {
      const source = readFileSync(resolve(ROOT, relative), 'utf8');
      expect(source, relative).not.toMatch(/set(?:Load)?Error\(errorMessage\(/);
    }
  });

  it('gives every reviewed collection page loading, error, empty, and retry branches', () => {
    const paths = ['pages/Rooms/index.tsx', 'pages/CheckItems/index.tsx', 'pages/Templates/index.tsx', 'pages/Plans/index.tsx', 'pages/Exceptions/index.tsx'];
    for (const relative of paths) {
      const source = readFileSync(resolve(ROOT, relative), 'utf8');
      expect(source, relative).toContain('setLoading(true)');
      expect(source, relative).toContain('loadError');
      expect(source, relative).toContain("t('retry'");
    }
  });

  it('distinguishes task 404 from retryable load errors and uses a localized catch-all route', () => {
    const task = readFileSync(resolve(ROOT, 'pages/TaskExecute/index.tsx'), 'utf8');
    const app = readFileSync(resolve(ROOT, 'app.tsx'), 'utf8');
    expect(task).toContain('httpStatus(loadError) === 404');
    expect(task).toContain("t('retry'");
    expect(app).toContain('NotFoundPage');
    expect(app).not.toContain('<Route path="*" element={<Navigate to="/tasks" replace />} />');
  });

  it('uses a localized photo fallback for native processing errors', () => {
    const source = readFileSync(resolve(ROOT, 'components/inspection/PhotoCapture.tsx'), 'utf8');
    expect(source).toContain("localizedError('photoUploadError', 'ui')");
  });
});
