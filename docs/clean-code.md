# Clean Code

This document shows how the clean-code principles are applied in Community Voice, with examples from the code. It also records the measurements taken before and after each refactoring step, so the effect of the refactoring can be checked.

## Contents

- [Principles, with examples](#principles-with-examples)
  - [Meaningful names](#meaningful-names)
  - [Small functions that do one thing](#small-functions-that-do-one-thing)
  - [Single responsibility](#single-responsibility)
  - [Data types and validated data](#data-types-and-validated-data)
  - [Error handling](#error-handling)
  - [Least astonishment](#least-astonishment)
  - [YAGNI: no code that is not needed](#yagni-no-code-that-is-not-needed)
  - [Comments that explain why](#comments-that-explain-why)
- [Measuring the code](#measuring-the-code)
- [Result](#result)

## Principles, with examples

Each example shows the code before and after the refactoring. The commits named here contain the full change.

### Meaningful names

A name should say what a value holds or what a module does, so the reader does not have to look it up.

Before, the same name `result` stood for very different things: an account from Firebase, a raw HTTP response body, and a validation outcome.

```js
const result = await callIdentityToolkit('signInWithPassword', { email, password, returnSecureToken: true });
return { idToken: result.idToken, uid: result.localId };
```

After ([`firebase-identity.js`](../src/services/firebase-identity.js), commit `2dea2c2`):

```js
const account = await callIdentityToolkit('signInWithPassword', { email, password, returnSecureToken: true });
return { idToken: account.idToken, uid: account.localId };
```

Files were named the same way. `middleware/index.js` became [`access-control.js`](../src/middleware/access-control.js) and `routes/index.js` became [`accounts.js`](../src/routes/accounts.js), so a file list shows what each file does. Each file now exports its functions by name, such as `requireVerifiedUser` and `requireAdmin`, instead of one default object.

### Small functions that do one thing

A function should do one thing at one level of detail. Its steps get their own names.

Before, `register` created the Firebase account, set the display name, sent the verification email, created the database profile, and picked the error message, all in one function with 17 statements:

```js
const account = await signUpWithPassword(values.email, values.password);
const displayName = `${values.name} ${values.surname}`;
await nameAccount(account.uid, displayName);
await sendVerificationEmail(account.idToken);
await findOrCreateProfile({ uid: account.uid, email: account.email, name: displayName });
logSecurityEvent('account.registered', req, { firebaseUid: account.uid });
```

After ([`auth-controller.js`](../src/controllers/auth-controller.js), commit `50cfdb2`), the controller only handles the request and the response:

```js
const firebaseUid = await createAccount(values);
logSecurityEvent('account.registered', req, { firebaseUid });
return renderSignIn(res, 201, { notice: REGISTERED });
```

The steps of creating an account are in [`account-service.js`](../src/services/account-service.js), and choosing the message for a failure is in `describeRegistrationFailure`. ESLint keeps every function within 30 lines, 15 statements, and 8 paths (see [Measuring the code](#measuring-the-code)).

The same rule applies to parameters. `showError(res, status, message, errorId)` had four. It became `showErrorPage(res, { status, message, errorId })`, so a call shows which value is which.

### Single responsibility

Each module should have one reason to change.

Before, `src/app.js` had 239 lines. It set up the application, held all 15 routes, and talked to the database directly. The report route checked the neighbourhood, saved the image, wrote the report, and cleaned up after a failure:

```js
const neighborhood = await prisma.neighborhood.findUnique({ where: { id: neighborhoodId } });
if (!neighborhood) {
  return res.status(422).send('Invalid neighborhoodId.');
}
image = req.file ? await saveImage(req.file) : null;
const report = await createReportWithHistory({ title, description, neighborhoodId, author: req.currentUser, image });
```

After (commits `7e1b0ca` and `cc5fe11`), each layer has one job:

| Layer | Example | Responsible for |
|---|---|---|
| Wiring | [`app.js`](../src/app.js), 49 lines | The order of middleware and routes |
| Routes | [`routes/reports.js`](../src/routes/reports.js) | Translating between HTTP and the services |
| Policies | [`policies/report-status.js`](../src/policies/report-status.js) | Rules, such as which status may follow which |
| Services | [`services/report-service.js`](../src/services/report-service.js) | Database and file work |
| Validation | [`validation/forms.js`](../src/validation/forms.js) | What a form must contain |

The route now only calls the service:

```js
const report = await createReport(values, req.currentUser, req.file);
```

Because the rules have no database or HTTP code, they are tested on their own, as plain functions ([`report-status.test.js`](../tests/Jest/report-status.test.js)).

### Data types and validated data

Data should have a clear shape, and the program should only work with data that has been checked.

- Every form is turned into a known shape by a [zod](https://zod.dev) schema in [`forms.js`](../src/validation/forms.js) before a route uses it. `checkForm` returns either `values`, with only the defined fields, trimmed and within their limits, or a `problem`. Routes never read `req.body` directly.
- A report's status is a database enum (`OPEN`, `IN_PROGRESS`, `RESOLVED` in [`schema.prisma`](../prisma/schema.prisma)), so no other value can be stored. The code uses the list `STATUS_STEPS` instead of spelling the strings out again.
- Numbers with a meaning have names: `REPORTS_PER_PAGE`, `MAX_LENGTH.title`, `MIN_NEW_PASSWORD_LENGTH`. Changing a limit means changing one line.
- Record IDs are checked against their format before any database query, so a malformed ID never reaches the database.

### Error handling

Errors should be handled in one place, with a clear difference between what the visitor sees and what the developer needs.

- Expected failures have their own error classes: `UnknownNeighborhoodError`, `UnsupportedImageError`, `ProfileConflictError`, `StatusChangedMeanwhileError`, and `FirebaseIdentityError`. A route checks the class with `instanceof` and answers with a fixed text and the right status code.
- Everything else is passed on with `next(error)` to one handler, [`error-handler.js`](../src/middleware/error-handler.js). It writes the details to the server log under a short error ID and shows the visitor only a general message with that ID.
- Visitors never see the text of an error. Before commit `788ef1f`, the report route sent `error.message` to the browser. Now it sends a fixed text, so a changed or unexpected message cannot leak details.
- A failed step cleans up after itself. If saving a report fails after its image was written, `createReport` removes the image again.

### Least astonishment

The application should behave the way a user or developer expects.

- Before commit `12aef23`, a visitor who opened a protected page without logging in got raw JSON in the browser: `{"error":"Please log in."}`. Now they see the sign-in page with "Please log in to continue.", and other refusals show the normal error page with the reason. The status codes stayed 401 and 403.
- The home page showed fixed numbers (1524, 1280, 2390) that looked like real data. It now shows the real counts.
- The tracking page showed the same progress tracker for every report. It now shows each report's real status.
- A function's name says everything it does. `findOrCreateProfile` says that it may create a profile. `findProfile` only reads.

### YAGNI: no code that is not needed

"You aren't gonna need it": code that nothing uses still has to be read, kept working, and secured.

Step 4 removed 4 unused images, 6 exports that only their own module used, a **Setting** link and a feedback form that led to the 404 page, and the styles that only the feedback form used. The old browser tests, which could not run, were replaced in step 6. The removed code is still in the Git history if it is ever needed.

### Comments that explain why

A comment should say what the code cannot: the reason for a decision, a rule from outside, or a danger.

Step 3 removed 46 comments from the templates that only repeated the markup, such as "Shared navigation bar" above the include of the navigation bar. The comments that stayed explain decisions, for example in [`report-status-service.js`](../src/services/report-status-service.js):

```js
// The report is only updated if it still has the status the administrator saw. Without this check,
// two administrators clicking at the same time could both succeed, and the history would show a change
// from a status the report no longer had.
```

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

### Step 5: the report status workflow

The status rules are the most involved logic in the project, so they are kept apart from everything else:

| Part | File | Job |
|---|---|---|
| Rules | [`report-status.js`](../src/policies/report-status.js) | Which status may follow which. Plain functions with no database or HTTP, so they are tested on their own |
| Database | [`report-status-service.js`](../src/services/report-status-service.js) | Changes the status and records it in `StatusChange`, in one transaction |
| HTTP | [`routes/report-status.js`](../src/routes/report-status.js) | Checks who is asking and what they sent, then calls the two parts above |

The rules: a report moves one step at a time, forward as the work progresses or back one step to correct a mistake. Skipping a step is refused, so the history always shows every step.

The status only changes if the report still has the status the administrator saw. Without this check, two administrators clicking at the same time could both succeed, and the history would show a change from a status the report no longer had. The second click now gets a message to reload the page.

The tracker on the tracking page, which used to be a fixed picture, now shows the real status of each report.

### Step 6: browser tests

The old Playwright tests could not run: they used port 4000, a `/reset-database` route that does not exist, and form fields the forms no longer have. They were replaced by tests that only check what Jest cannot, because Jest never runs the page scripts:

| Test | What it would catch |
|---|---|
| Every public page loads without console errors | A script blocked by the Content Security Policy, or a script that crashes |
| The profile menu opens and closes | A broken menu script |
| The report form's neighborhood list follows the city | A broken city and neighborhood script |
| The charts and the home-page counts show the numbers from `/api/stats` | A chart or count that is drawn from the wrong data, or not at all |

The tests only read pages, so they can run against the development database. To confirm they catch problems, the menu script and the home-page counts were broken on purpose: three tests failed.

## Result

| Measure | Before | After |
|---|---|---|
| Clean-code findings | 5 | 0, plus the one exception Express requires |
| Lines in `src/app.js` | 239 | 49 |
| Limits checked on every pull request | No | Yes, as errors in the "Lint" check |
| Placeholders that looked like working features | Home-page counts, status tracker, Settings link, feedback form | None of these. The remaining ones are listed in the [README](../README.md#project-status-and-known-limitations) |
| Jest tests | 286 | 314 |
| Browser tests that run | 0 | 10 |

Every step was a separate pull request that passed all tests, lint, and the security checks before it was merged.
