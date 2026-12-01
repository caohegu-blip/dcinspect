import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8').replace(/\s+/g, ' ');

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped} \\{([^}]*)\\}`))?.[1] ?? '';
}

function media(query: string): string {
  const start = css.indexOf(`@media (${query})`);
  if (start < 0) return '';
  const next = css.indexOf('@media (', start + 1);
  return css.slice(start, next < 0 ? undefined : next);
}

describe('responsive bilingual layout contract', () => {
  it('stacks bilingual fields throughout the sub-768px range', () => {
    const mobile = media('max-width: 767px');
    expect(mobile).toContain('.field-grid, .bilingual-form { grid-template-columns: 1fr; }');
    expect(mobile).toContain('.field-full { grid-column: auto; }');
  });

  it.each(['.tab', '.selection-item', '.check-row'])('%s has at least a 36px touch target', (selector) => {
    expect(rule(selector)).toMatch(/min-height:\s*36px/);
  });

  it('contains long Thai labels without forcing horizontal page overflow', () => {
    expect(rule('.tabs')).toMatch(/min-width:\s*0/);
    expect(rule('.tabs')).toMatch(/max-width:\s*100%/);
    expect(rule('.selection-item span')).toMatch(/min-width:\s*0/);
    expect(rule('.selection-item b')).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule('.option-check')).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
