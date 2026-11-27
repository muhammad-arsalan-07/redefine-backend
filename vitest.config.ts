import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    // SQL schema tests need live local databases; they run only through
    // `npm run test:db:mysql` / `npm run test:db:mariadb`.
    exclude: [...configDefaults.exclude, 'test/sql/**'],
    env: { NODE_ENV: 'test' },
  },
});
