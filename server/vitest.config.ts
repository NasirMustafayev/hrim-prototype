import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Integration tests share one Postgres database, so they cannot run in
    // parallel against each other without stepping on the same rows.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
