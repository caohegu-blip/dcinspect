import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@server': path.resolve(__dirname, 'server'),
      '@shared': path.resolve(__dirname, 'shared'),
      '@client': path.resolve(__dirname, 'client'),
    },
  },
  test: {
    environment: 'node',
    include: ['client/**/*.spec.ts', 'server/**/*.spec.ts', 'shared/**/*.spec.ts'],
  },
});
