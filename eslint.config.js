import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage', 'playwright-report', 'test-results', '.vercel', 'public', 'api/*.js'] },
  ...tseslint.configs.recommended,
  {
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  {
    // src/core stays pure: no DOM, network, storage, clock or randomness of its own.
    files: ['src/core/**/*.ts'],
    ignores: ['src/core/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'indexedDB', 'fetch', 'navigator'],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Pass time in; core has no clock.' },
        { object: 'Math', property: 'random', message: 'Pass randomness in; core has none.' },
      ],
      'no-restricted-imports': ['error', { patterns: [{ group: ['../*', '!../core*'], message: 'core imports only from core.' }] }],
    },
  },
);
