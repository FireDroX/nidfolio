import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup/test-env.ts'],
    globalSetup: ['./test/setup/global-setup.mjs'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
