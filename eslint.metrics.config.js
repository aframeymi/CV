// Clean-code measurements: the normal lint rules plus limits on how large and tangled a function may be.
// Run with `npm run lint:metrics`. Findings are warnings and do not fail the build yet: the refactoring steps
// bring the code under these limits, and then the rules move into eslint.config.js as errors.
import baseConfig from './eslint.config.js';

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
  ...baseConfig,
  {
    // Application code only: test files are long lists of examples by design
    files: ['src/**/*.js', 'public/**/*.js', 'prisma/**/*.js', 'prismaClient.js'],
    rules: {
      complexity: ['warn', LIMITS.complexity],
      'max-lines-per-function': ['warn', { max: LIMITS.linesPerFunction, skipBlankLines: true, skipComments: true }],
      'max-params': ['warn', LIMITS.params],
      'max-depth': ['warn', LIMITS.depth],
      'max-statements': ['warn', LIMITS.statements],
      'max-nested-callbacks': ['warn', LIMITS.nestedCallbacks],
      'max-lines': ['warn', { max: LIMITS.linesPerFile, skipBlankLines: true, skipComments: true }],
    },
  },
];
