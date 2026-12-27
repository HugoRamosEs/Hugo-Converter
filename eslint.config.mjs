import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      // Covers come straight from each platform's CDN, so no server work is needed.
      '@next/next/no-img-element': 'off',
    },
  },
  globalIgnores(['.next/**', '.claude/**', 'apm_modules/**', 'public/engines/**', 'next-env.d.ts']),
])
