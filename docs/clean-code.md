# Clean Code

This document shows how the clean-code principles are applied in Community Voice, with examples from the code. It also records the measurements taken before and after each refactoring step, so the effect of the refactoring can be checked.

## Measuring the code

`npm run lint` checks, among other things, how large and tangled the code may be ([`eslint.config.js`](../eslint.config.js)). These limits apply to the application code in `src/`, `public/`, and `prisma/`, not to the tests, which are long lists of examples by design.

| Rule | Limit | Why |
|---|---|---|
| `complexity` | 8 paths per function | Each `if`, `&&`, `?:`, `case`, or `catch` adds a path that has to be understood and tested |
| `max-lines-per-function` | 30 lines | A function that does one thing fits on a screen |
| `max-statements` | 15 per function | Many statements usually mean several steps that deserve their own names |
| `max-params` | 3 | More parameters usually mean the function does several things, or wants one object |
| `max-depth` | 3 nested blocks | Deep nesting hides the main path |
| `max-nested-callbacks` | 3 | Callbacks inside callbacks are hard to follow |
| `max-lines` | 150 lines per file | A larger file usually holds several responsibilities |

Blank lines and comments are not counted. During the refactoring, the limits were reported as warnings by a separate command, `npm run lint:metrics`. Once the code was within them (step 3), they became errors in the normal lint, so the "Lint" check on every pull request now fails if new code breaks one.

### Baseline

Measured on 7 December 2026, before the clean-code refactoring: 24 source files, 5 findings.

| File | Finding | Plan |
|---|---|---|
| `src/app.js` | 192 lines, limit 150 | Split into route modules (step 2) |
| `src/app.js` | The report submission route has 19 statements, limit 15 | Move saving the report into a service (step 2) |
| `src/controllers/auth-controller.js` | `register` has 17 statements, limit 15 | Split into named steps (step 3) |
| `src/middleware/error-handler.js` | `showError` has 4 parameters, limit 3 | Pass the message details as one object (step 3) |
| `src/middleware/error-handler.js` | `handleError` has 4 parameters, limit 3 | Kept: Express recognises an error handler only by its four parameters `(error, req, res, next)` |

Most of the code was already within the limits, because the security work split it into small, single-purpose modules. The main problem the numbers show is `src/app.js`, which sets up the application, defines 15 routes, and contains the logic for saving a report.

### After step 2: splitting `app.js`

3 findings remain. Both findings in `src/app.js` are gone.

| Measure | Before | After |
|---|---|---|
| Lines in `src/app.js` | 239 | 49 |
| Responsibilities of `src/app.js` | Setup, 15 routes, database work | Setup only |
| Findings | 5 | 3 |

How it was done, in two commits that each passed all tests:

1. The database work moved into services: [`report-service.js`](../src/services/report-service.js), [`locations.js`](../src/services/locations.js), and the admin query in [`report-statistics.js`](../src/services/report-statistics.js). The routes only translate between HTTP and those functions.
2. The routes moved into [`src/routes/`](../src/routes), one module per area: accounts, pages, reports, and statistics.

The tests were not changed, so they show that the behaviour stayed the same. In addition, 18 requests to the running application gave the same status codes before and after the split.

### After step 3: consistency

1 finding remained, the four parameters of `handleError`, which Express requires. It is marked in the code with its reason, and the limits are now errors in the normal lint.

| Measure | Baseline | After step 2 | After step 3 |
|---|---|---|---|
| Findings | 5 | 3 | 0, plus the one required exception |
| Limits enforced in CI | No | No | Yes |

- `register` (17 statements) now only handles the request and the response. Creating the account moved into [`account-service.js`](../src/services/account-service.js), and choosing the error message into `describeRegistrationFailure`.
- `showError` (4 parameters) became `showErrorPage(res, { status, message, errorId })`, which other middleware also uses to explain a refusal.

### After step 4: dead code

Code that nothing used, or that only pretended to work, was removed (YAGNI).

| Removed | Why |
|---|---|
| 4 images in `public/` | No page referenced them |
| 6 exports | Only used inside their own module, so they are now private |
| The **Setting** menu link and the home-page feedback form | Both led to pages that do not exist and showed the 404 page |
| The fixed numbers 1524, 1280, and 2390 on the home page | They looked like real data but were not. [`home.js`](../public/home.js) now reads the real counts from `/api/stats`, the same public endpoint the graph page uses |
