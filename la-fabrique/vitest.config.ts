import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Les parcours Playwright (e2e/) se lancent avec `npm run e2e`.
  test: { include: ['tests/**/*.test.ts'] },
});
