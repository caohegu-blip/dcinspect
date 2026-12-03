import { expect, it } from 'vitest';

it('loads the application module for HTTP tests', async () => {
  const module = await import('./app.module');
  expect(module.AppModule).toBeDefined();
}, 30_000);
