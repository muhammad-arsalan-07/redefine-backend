import { defineConfig } from 'vitest/config';

/** Dedicated config for the live MySQL/MariaDB schema suite. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/sql/**/*.spec.ts'],
    hookTimeout: 120_000,
    env: { NODE_ENV: 'test' },
  },
});
