import { defineConfig } from 'eslint/config'

export default defineConfig([
  { ignores: ['dist/**'] },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: {
      globals: {
        self: 'readonly',
        fetch: 'readonly',
        caches: 'readonly',
        URL: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        Blob: 'readonly',
        process: 'readonly',
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      'no-unreachable': 'error',
      'no-constant-condition': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
])
