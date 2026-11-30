import js from '@eslint/js';
import react from 'eslint-plugin-react';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      '.vercel/**',
      'supabase/.temp/**'
    ]
  },
  {
    files: ['**/*.{js,jsx}'],
    ...js.configs.recommended,
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react },
    rules: {
      ...js.configs.recommended.rules,
      'react/jsx-uses-react': 'error',
      'react/jsx-uses-vars': 'error'
    }
  },
  {
    files: ['src/**/*.{js,jsx}', 'e2e/**/*.js'],
    languageOptions: { globals: { ...globals.browser } }
  },
  {
    files: ['server/**/*.js', 'api/**/*.js', 'e2e/**/*.js', 'src/**/*.test.js', '*.config.js'],
    languageOptions: { globals: { ...globals.node } }
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker } }
  }
];
