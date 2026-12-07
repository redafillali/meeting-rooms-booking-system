import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Integration files share one database, so they run one after another.
    fileParallelism: false,
    // next-intl imports next/* subpaths without extensions, which plain Node cannot resolve.
    server: { deps: { inline: [/next-intl/] } },
    coverage: {
      provider: 'v8',
      include: ['src/features/*/domain/**', 'src/server/policies/**'],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
