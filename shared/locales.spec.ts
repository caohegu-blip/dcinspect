import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import zhCommon from './locales/zh/common.json';
import thCommon from './locales/th/common.json';
import zhUi from './locales/zh/ui.json';
import thUi from './locales/th/ui.json';
import zhValidation from './locales/zh/validation.json';
import thValidation from './locales/th/validation.json';
import zhErrors from './locales/zh/errors.json';
import thErrors from './locales/th/errors.json';

function flattenKeys(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return prefix ? [prefix] : [];
  return Object.entries(value).flatMap(([key, child]) => flattenKeys(child, prefix ? `${prefix}.${key}` : key));
}

describe('translation resources', () => {
  it.each([
    ['common', zhCommon, thCommon],
    ['ui', zhUi, thUi],
    ['validation', zhValidation, thValidation],
    ['errors', zhErrors, thErrors],
  ])('%s has symmetric non-empty zh and th values', (_namespace, zh, th) => {
    const zhKeys = flattenKeys(zh).sort();
    const thKeys = flattenKeys(th).sort();
    expect(zhKeys).toEqual(thKeys);
    for (const key of zhKeys) {
      const zhValue = key.split('.').reduce((value: any, part) => value?.[part], zh as any);
      const thValue = key.split('.').reduce((value: any, part) => value?.[part], th as any);
      expect(String(zhValue).trim()).not.toBe('');
      expect(String(thValue).trim()).not.toBe('');
    }
  });

  it.each([
    ['zh', 'common'], ['th', 'common'], ['zh', 'ui'], ['th', 'ui'],
    ['zh', 'validation'], ['th', 'validation'], ['zh', 'errors'], ['th', 'errors'],
  ])('%s/%s source has no duplicate object keys', (language, namespace) => {
    const source = readFileSync(resolve(__dirname, 'locales', language, `${namespace}.json`), 'utf8');
    const keys = [...source.matchAll(/^\s*"([^"\\]+)"\s*:/gm)].map((match) => match[1]);
    expect(keys.length, `${language}/${namespace} contains duplicate keys`).toBe(new Set(keys).size);
  });
});
