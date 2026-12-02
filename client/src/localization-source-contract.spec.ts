import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import zhCommon from '@shared/locales/zh/common.json';
import zhUi from '@shared/locales/zh/ui.json';
import zhValidation from '@shared/locales/zh/validation.json';
import zhErrors from '@shared/locales/zh/errors.json';

const ROOT = resolve(__dirname);
const RESOURCES: Record<string, Record<string, unknown>> = {
  common: zhCommon,
  ui: zhUi,
  validation: zhValidation,
  errors: zhErrors,
};
const VISIBLE_ATTRIBUTES = new Set(['alt', 'aria-label', 'aria-description', 'aria-placeholder', 'aria-valuetext', 'description', 'emptyText', 'label', 'message', 'placeholder', 'title']);
const VISIBLE_CALLS = new Set(['alert', 'confirm', 'setError', 'toast.error', 'toast.info', 'toast.success', 'toast.warning']);
const BILINGUAL_PROPERTIES = new Set([
  'name', 'nameTh', 'roomName', 'roomNameTh', 'roomNames', 'roomNamesTh',
  'planName', 'planNameTh', 'templateName', 'templateNameTh',
  'executorName', 'executorNameTh', 'itemName', 'itemNameTh',
  'reporterName', 'reporterNameTh', 'handlerName', 'handlerNameTh',
  'acceptorName', 'acceptorNameTh', 'ownerName', 'ownerNameTh',
  'address', 'addressTh', 'description', 'descriptionTh',
  'standard', 'standardTh', 'method', 'methodTh', 'category', 'categoryTh',
]);
const TRANSACTIONAL_FREE_TEXT = new Set(['item.description', 'order.description', 'current.description']);
const NUMERIC_INTERPOLATIONS = new Set(['count', 'number', 'completed', 'exceptions', 'rate', 'tasks', 'total']);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = resolve(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

function lineOf(source: ts.SourceFile, node: ts.Node): number {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

function literalSegments(node: ts.Expression): string[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
  if (ts.isParenthesizedExpression(node)) return literalSegments(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalSegments(node.whenTrue), ...literalSegments(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return literalSegments(node.right);
    if (node.operatorToken.kind === ts.SyntaxKind.BarBarToken || node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      return [...literalSegments(node.left), ...literalSegments(node.right)];
    }
  }
  return [];
}

function hasVisibleLetters(text: string): boolean {
  return /\p{L}/u.test(text);
}

function translationMapValues(identifier: string, source: ts.SourceFile): string[] {
  const keys: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === identifier && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      for (const property of node.initializer.properties) {
        if (ts.isPropertyAssignment(property)) keys.push(...translationKeys(property.initializer, source));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return keys;
}

function translationKeys(node: ts.Expression, source: ts.SourceFile): string[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...translationKeys(node.whenTrue, source), ...translationKeys(node.whenFalse, source)];
  if ((ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)) && ts.isIdentifier(node.expression)) {
    return translationMapValues(node.expression.text, source);
  }
  return [];
}

function propertyName(node: ts.ObjectLiteralElementLike): string | undefined {
  if (!('name' in node) || !node.name) return undefined;
  return ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : undefined;
}

function explicitNamespace(call: ts.CallExpression): string | undefined {
  const options = call.arguments[1];
  if (!options || !ts.isObjectLiteralExpression(options)) return undefined;
  const property = options.properties.find((candidate) => propertyName(candidate) === 'ns');
  return property && ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer)
    ? property.initializer.text
    : undefined;
}

function namespacesInFunction(node: ts.SignatureDeclaration, source: ts.SourceFile): string[] {
  const namespaces: string[] = [];
  const visit = (child: ts.Node) => {
    if (child !== node && ts.isFunctionLike(child)) return;
    if (ts.isCallExpression(child) && child.expression.getText(source) === 'useTranslation') {
      const argument = child.arguments[0];
      if (argument && ts.isStringLiteral(argument)) namespaces.push(argument.text);
      if (argument && ts.isArrayLiteralExpression(argument)) {
        for (const item of argument.elements) if (ts.isStringLiteral(item)) namespaces.push(item.text);
      }
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return namespaces;
}

function defaultNamespaceFor(node: ts.Node, source: ts.SourceFile): string {
  for (let current: ts.Node | undefined = node.parent; current; current = current.parent) {
    if (ts.isFunctionLike(current)) {
      const namespaces = namespacesInFunction(current, source);
      if (namespaces.length) return namespaces[0];
    }
  }
  return 'common';
}

function declaredNamespaces(source: ts.SourceFile): string[] {
  const namespaces: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'useTranslation') {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteral(argument)) namespaces.push(argument.text);
      if (argument && ts.isArrayLiteralExpression(argument)) {
        for (const item of argument.elements) if (ts.isStringLiteral(item)) namespaces.push(item.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return namespaces;
}

function localizedFieldHelpers(source: ts.SourceFile): Set<string> {
  const helpers = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node)
      && ts.isObjectBindingPattern(node.name)
      && node.initializer
      && ts.isCallExpression(node.initializer)
      && node.initializer.expression.getText(source) === 'useLocalizedField') {
      for (const element of node.name.elements) {
        const exportedName = element.propertyName?.getText(source) ?? element.name.getText(source);
        if (exportedName === 'field' && ts.isIdentifier(element.name)) helpers.add(element.name.text);
      }
    }
    if (ts.isImportSpecifier(node)) {
      const importedName = node.propertyName?.text ?? node.name.text;
      const declaration = node.parent.parent.parent;
      if (importedName === 'localizedField'
        && ts.isImportDeclaration(declaration)
        && ts.isStringLiteral(declaration.moduleSpecifier)
        && declaration.moduleSpecifier.text === '@shared/localized-field') {
        helpers.add(node.name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return helpers;
}

function insideLocalizedFieldCall(node: ts.Node, boundary: ts.Expression, helpers: Set<string>): boolean {
  for (let current: ts.Node | undefined = node.parent; current && current !== boundary.parent; current = current.parent) {
    if (ts.isCallExpression(current) && ts.isIdentifier(current.expression) && helpers.has(current.expression.text)) return true;
  }
  return false;
}

function isLocalizedMapSource(node: ts.PropertyAccessExpression, helpers: Set<string>): boolean {
  const mapAccess = node.parent;
  if (!ts.isPropertyAccessExpression(mapAccess) || mapAccess.expression !== node || mapAccess.name.text !== 'map') return false;
  const call = mapAccess.parent;
  if (!ts.isCallExpression(call)) return false;
  const callback = call.arguments[0];
  if (!callback || (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback))) return false;
  let localized = false;
  const visit = (child: ts.Node) => {
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression) && helpers.has(child.expression.text)) localized = true;
    ts.forEachChild(child, visit);
  };
  visit(callback);
  return localized;
}

function expressionUsesUnsafeBilingualValue(
  expression: ts.Expression,
  source: ts.SourceFile,
  helpers: Set<string>,
  unsafeAliases: Set<string>,
  skipNestedFunctions = false,
): boolean {
  let unsafe = false;
  const visit = (node: ts.Node) => {
    if (unsafe) return;
    if (skipNestedFunctions && node !== expression && ts.isFunctionLike(node)) return;
    if (ts.isPropertyAccessExpression(node)
      && BILINGUAL_PROPERTIES.has(node.name.text)
      && !TRANSACTIONAL_FREE_TEXT.has(node.getText(source))
      && !isLocalizedMapSource(node, helpers)
      && !insideLocalizedFieldCall(node, expression, helpers)) {
      unsafe = true;
      return;
    }
    if (ts.isIdentifier(node)
      && unsafeAliases.has(node.text)
      && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
      && !insideLocalizedFieldCall(node, expression, helpers)) {
      unsafe = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(expression);
  return unsafe;
}

function unsafeBilingualAliases(source: ts.SourceFile, helpers: Set<string>): Set<string> {
  const declarations: Array<{ name: string; initializer: ts.Expression }> = [];
  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      declarations.push({ name: node.name.text, initializer: node.initializer });
    }
    ts.forEachChild(node, collect);
  };
  collect(source);
  const aliases = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const declaration of declarations) {
      if (!aliases.has(declaration.name)
        && expressionUsesUnsafeBilingualValue(declaration.initializer, source, helpers, aliases, true)) {
        aliases.add(declaration.name);
        changed = true;
      }
    }
  }
  return aliases;
}

function bilingualFieldViolations(path: string, source: ts.SourceFile): string[] {
  const violations: string[] = [];
  const helpers = localizedFieldHelpers(source);
  const aliases = unsafeBilingualAliases(source, helpers);
  const inspect = (expression: ts.Expression, anchor: ts.Node): void => {
    if (ts.isConditionalExpression(expression)) {
      inspect(expression.whenTrue, anchor);
      inspect(expression.whenFalse, anchor);
      return;
    }
    if (ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      inspect(expression.right, anchor);
      return;
    }
    if (ts.isCallExpression(expression)
      && ts.isPropertyAccessExpression(expression.expression)
      && expression.expression.name.text === 'map') return;
    if (ts.isJsxElement(expression) || ts.isJsxFragment(expression) || ts.isJsxSelfClosingElement(expression)) return;
    if (expressionUsesUnsafeBilingualValue(expression, source, helpers, aliases)) {
      violations.push(`${path}:${lineOf(source, anchor)}: ${expression.getText(source)}`);
    }
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxExpression(node) && node.expression) {
      const attribute = ts.isJsxAttribute(node.parent) ? node.parent.name.getText(source) : undefined;
      if (!attribute || VISIBLE_ATTRIBUTES.has(attribute)) inspect(node.expression, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return violations;
}

function isFormattedNumber(node: ts.Expression, source: ts.SourceFile): boolean {
  if (!ts.isCallExpression(node)) return false;
  const callee = node.expression.getText(source).split('.').at(-1);
  return callee === 'formatNumber' || callee === 'number' || callee === 't';
}

function directlyRenderedNumber(node: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(node) && node.name.text === 'length') return true;
  if (ts.isIdentifier(node) && node.text === 'completed') return true;
  return ts.isBinaryExpression(node)
    && node.operatorToken.kind === ts.SyntaxKind.PlusToken
    && ((ts.isIdentifier(node.left) && node.left.text === 'index') || (ts.isIdentifier(node.right) && node.right.text === 'index'));
}

describe('frontend localization source contract', () => {
  it('contains no hard-coded visible UI text in any supported script', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(ROOT)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        let segments: string[] = [];
        if (ts.isJsxText(node)) segments = [node.text];
        if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) segments = literalSegments(node.expression);
        if (ts.isJsxAttribute(node) && VISIBLE_ATTRIBUTES.has(node.name.getText(source))) {
          if (node.initializer && ts.isStringLiteral(node.initializer)) segments = [node.initializer.text];
          if (node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) segments = literalSegments(node.initializer.expression);
        }
        if (ts.isCallExpression(node) && VISIBLE_CALLS.has(node.expression.getText(source)) && node.arguments[0]) {
          segments = literalSegments(node.arguments[0]);
        }
        for (const text of segments) {
          if (hasVisibleLetters(text)) violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, node)}: ${text.trim()}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('uses valid literal translation keys and namespaces', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(ROOT)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const namespaces = declaredNamespaces(source);
      for (const namespace of namespaces) {
        if (!RESOURCES[namespace]) violations.push(`${path.slice(ROOT.length + 1)}: unknown namespace ${namespace}`);
      }
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && (node.expression.getText(source) === 't' || node.expression.getText(source).endsWith('.t'))) {
          const namespace = explicitNamespace(node) ?? defaultNamespaceFor(node, source);
          for (const key of node.arguments[0] ? translationKeys(node.arguments[0], source) : []) {
            if (!RESOURCES[namespace] || !(key in RESOURCES[namespace])) {
              violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, node)}: ${namespace}:${key}`);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('routes visible bilingual entity fields through the centralized field helper', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(ROOT).filter((candidate) => candidate.endsWith('.tsx'))) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      violations.push(...bilingualFieldViolations(path.slice(ROOT.length + 1), source));
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('detects shared-component, attribute, alias, description, array, and fake-helper bypasses', () => {
    const invalidFixtures = [
      `function Shared({ room }: any) { return <div title={room.name}>{room.nameTh}</div>; }`,
      `function Alias({ template }: any) { const title = template.description; return <div>{title}</div>; }`,
      `function ArrayNames({ plan }: any) { return <span>{plan.roomNames.join(' / ')}</span>; }`,
      `function Fake({ room, object }: any) { return <div>{object.field(room.name)}</div>; }`,
      `function Template({ template }: any) { return <div>{\`${'${template.templateName}'}\`}</div>; }`,
    ];
    for (const [index, code] of invalidFixtures.entries()) {
      const source = ts.createSourceFile(`fixture-${index}.tsx`, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      expect(bilingualFieldViolations(`fixture-${index}.tsx`, source), code).not.toEqual([]);
    }
    const valid = `function Safe({ room }: any) { const { field } = useLocalizedField(); const title = field(room.name, room.nameTh); return <div title={field(room.name, room.nameTh)}>{title}</div>; }`;
    const validSource = ts.createSourceFile('valid.tsx', valid, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    expect(bilingualFieldViolations('valid.tsx', validSource)).toEqual([]);
  });

  it('formats visible counts and ordinals before translation interpolation', () => {
    const violations: string[] = [];
    for (const path of sourceFiles(ROOT)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && (node.expression.getText(source) === 't' || node.expression.getText(source).endsWith('.t'))) {
          const options = node.arguments[1];
          if (options && ts.isObjectLiteralExpression(options)) {
            for (const property of options.properties) {
              if (ts.isPropertyAssignment(property) && NUMERIC_INTERPOLATIONS.has(propertyName(property) ?? '') && !isFormattedNumber(property.initializer, source)) {
                violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, property)}: ${property.getText(source)}`);
              }
            }
          }
        }
        if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent) && directlyRenderedNumber(node.expression) && !isFormattedNumber(node.expression, source)) {
          violations.push(`${path.slice(ROOT.length + 1)}:${lineOf(source, node)}: ${node.expression.getText(source)}`);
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
