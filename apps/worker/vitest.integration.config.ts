import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@paysplit/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
      '@paysplit/ledger': fileURLToPath(
        new URL('../../packages/ledger/src/index.ts', import.meta.url),
      ),
      '@paysplit/providers': fileURLToPath(
        new URL('../../packages/providers/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
