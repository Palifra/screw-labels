import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src/web',
  build: { outDir: '../../dist/web', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:4912' } },
  test: { root: '.', include: ['tests/core/**/*.test.ts', 'tests/server/**/*.test.ts'] },
});
