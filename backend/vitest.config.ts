import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/setup/global-setup.ts'],
    setupFiles: ['tests/setup/env.ts'],
    // All files share one database, so run them one after another.
    fileParallelism: false,
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/server.ts'] },
  },
});
