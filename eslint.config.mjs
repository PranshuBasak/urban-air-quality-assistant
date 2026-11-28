import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores([
    '.output/', '.vercel/', '.tanstack/', 'playwright-report/', 'test-results/', 'src/routeTree.gen.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
  {
    files: ['**/*.mjs', 'scripts/sw.template.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { URL: 'readonly', Request: 'readonly', Response: 'readonly', fetch: 'readonly' },
    },
  },
  {
    files: ['scripts/sw.template.js'],
    languageOptions: {
      globals: { self: 'readonly', caches: 'readonly', __PRECACHE_ASSETS__: 'readonly' },
    },
  },
)
