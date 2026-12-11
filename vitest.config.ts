import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Playwright E2E lives in tests/ and runs via `npm run test:e2e`.
    exclude: ['tests/**', 'node_modules/**', 'dist/**'],
  },
});
