import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@paysplit/shared',
        replacement: fileURLToPath(new URL('./packages/shared/src/index.ts', import.meta.url)),
      },
      {
        find: '@paysplit/providers',
        replacement: fileURLToPath(new URL('./packages/providers/src/index.ts', import.meta.url)),
      },
      // Plain-TypeScript tests under apps/web import through the web app's `@/` alias.
      {
        find: /^@\//,
        replacement: fileURLToPath(new URL('./apps/web/src/', import.meta.url)),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['packages/shared/src/**/*.ts', 'packages/ledger/src/**/*.ts'],
      exclude: ['**/*.test.ts'],
      thresholds: {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    },
  },
});
