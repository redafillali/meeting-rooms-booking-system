import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import i18next from 'eslint-plugin-i18next';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    '.remember/**',
    'design/**',
    'coverage/**',
  ]),
  {
    // Architecture layers (plan section 3). Grows with the features folder.
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'domain', pattern: 'src/features/*/domain' },
        { type: 'app', pattern: 'src/app' },
        { type: 'components', pattern: 'src/components' },
      ],
      'boundaries/files': [
        { pattern: 'src/features/*/repository.ts', category: 'repository' },
        { pattern: 'src/features/*/service.ts', category: 'service' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'domain' } },
              disallow: {
                to: {
                  file: { categories: ['repository', 'service'] },
                },
              },
              message: 'domain must stay pure: no repository or service imports',
            },
            {
              from: { element: { type: ['app', 'components'] } },
              disallow: { to: { file: { categories: 'repository' } } },
              message: 'UI must call actions or services, never a repository',
            },
          ],
        },
      ],
    },
  },
  {
    // S15 / DRY rule 9: process.env is read only by the config module (and the CSP proxy flag).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/server/config/**', 'src/proxy.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: 'Use getConfig() from @/server/config.' },
      ],
    },
  },
  {
    // Language policy: no literal user-facing text in JSX.
    files: ['src/**/*.tsx'],
    ignores: ['src/app/layout.tsx'],
    ...i18next.configs['flat/recommended'],
  },
]);
