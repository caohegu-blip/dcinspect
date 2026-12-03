import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('browser tab title', () => {
  it.each(['client/index.html', 'docker-deploy/client/index.html'])(
    'uses the inspection system name in %s',
    (path) => {
      const html = readFileSync(resolve(__dirname, '..', path), 'utf8');
      expect(html).toContain('<title>机房巡检系统</title>');
    },
  );
});
