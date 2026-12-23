import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'node_modules', '.work', 'art', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  {
    files: ['scripts/*.mjs'],
    languageOptions: {
      globals: Object.fromEntries(
        'URL process TextEncoder Buffer console createImageBitmap fetch OffscreenCanvas FileReader window document scrollTo'
          .split(' ')
          .map((name) => [name, 'readonly']),
      ),
    },
  },
  ...ts.configs.strict,
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
);
