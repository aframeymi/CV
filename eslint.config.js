// Static analysis: ESLint's recommended rules catch common bugs, eslint-plugin-security flags patterns
// that often lead to vulnerabilities, such as dynamic file paths or unsafe regular expressions, and the
// clean-code limits keep functions small and simple.
import js from '@eslint/js';
import security from 'eslint-plugin-security';
import globals from 'globals';

// Limits taken from common clean-code guidance: a function should do one thing and fit on a screen
const LIMITS = {
  complexity: 8, // independent paths through a function (if, else, &&, ||, ?:, case, catch ...)
  linesPerFunction: 30, // without blank lines and comments
  params: 3, // more usually means the function does several things, or wants one object
  depth: 3, // nested blocks inside a function
  statements: 15, // statements in one function
  nestedCallbacks: 3,
  linesPerFile: 150, // without blank lines and comments: a larger file usually holds several responsibilities
};

export default [
  {
    // The Playwright tests still use fields and routes that no longer exist, and will be rewritten
    ignores: ['node_modules/', 'playwright-report/', 'test-results/', 'tests/E2E/'],
  },
  js.configs.recommended,
  security.configs.recommended,
  {
    rules: {
      // Flags every obj[key], even with constant or numeric keys. All cases found were reviewed: user
      // input never chooses a property name, since the form rules drop fields they do not define.
      'security/detect-object-injection': 'off',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
  },
  {
    // Application code only: test files are long lists of examples by design
    files: ['src/**/*.js', 'public/**/*.js', 'prisma/**/*.js', 'prismaClient.js'],
    rules: {
      complexity: ['error', LIMITS.complexity],
      'max-lines-per-function': ['error', { max: LIMITS.linesPerFunction, skipBlankLines: true, skipComments: true }],
      'max-params': ['error', LIMITS.params],
      'max-depth': ['error', LIMITS.depth],
      'max-statements': ['error', LIMITS.statements],
      'max-nested-callbacks': ['error', LIMITS.nestedCallbacks],
      'max-lines': ['error', { max: LIMITS.linesPerFile, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Scripts for the browser, loaded with <script src>. Chart comes from /vendor/chart.umd.js.
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, Chart: 'readonly' } },
  },
  {
    files: ['tests/Jest/**/*.js', 'jest.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
    rules: {
      // Tests build file paths and patterns from their own fixtures, never from outside input
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-non-literal-regexp': 'off',
    },
  },
];
