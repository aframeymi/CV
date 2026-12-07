# Threat Model: Community Voice

This document records what the application must protect, who could attack it, how, and what is being done about each threat. The [security overview](README.md) explains the protections by topic. It describes the application **as it is now**, so most threats are still marked open. The status column is updated as each fix lands.

## Contents

- [1. Scope and method](#1-scope-and-method)
- [2. System overview](#2-system-overview)
- [3. Assets](#3-assets)
- [4. Threat actors](#4-threat-actors)
- [5. Entry points](#5-entry-points)
- [6. Threats by layer](#6-threats-by-layer)
- [7. STRIDE coverage](#7-stride-coverage)
- [8. Accepted risks and shared responsibility](#8-accepted-risks-and-shared-responsibility)
- [9. Assumptions to verify](#9-assumptions-to-verify)

## 1. Scope and method

**In scope:** the Express application, its EJS views, the PostgreSQL data, the integration with Firebase Authentication, the hosting setup, and the development process.

**Method:** the system was drawn as a data-flow diagram, each trust boundary was examined with **STRIDE**, and the threats were grouped by layer.

| Letter | Threat | Property it violates |
|---|---|---|
| **S** | Spoofing | Authenticity |
| **T** | Tampering | Integrity |
| **R** | Repudiation | Non-repudiation |
| **I** | Information disclosure | Confidentiality |
| **D** | Denial of service | Availability |
| **E** | Elevation of privilege | Authorization |

**Risk rating:** likelihood and impact are each judged low, medium, or high.

| Likelihood \ Impact | Low | Medium | High |
|---|---|---|---|
| **High** | Medium | High | Critical |
| **Medium** | Low | Medium | High |
| **Low** | Low | Low | Medium |

**Status values:** *Open* means not yet addressed, *Mitigated* means fixed in the code, and *Accepted* means knowingly left in place, with the reason given in [section 8](#8-accepted-risks-and-shared-responsibility). The *Fix* column names the step of the security plan that addresses the threat.

## 2. System overview

Community Voice lets citizens report infrastructure problems to the municipality. Users register, log in, submit reports with an optional image, and track reports. Administrators can delete any report and view statistics.

Each dashed box below is a trust zone. Data crossing from one zone to another crosses a **trust boundary**, and that is where checks must happen.

```mermaid
flowchart LR
    subgraph Z1["Untrusted: the internet"]
        Browser["Browser<br/>citizen, admin, or attacker"]
    end

    subgraph Z2["Hosting: Cloudflare and Render"]
        Cloudflare["Cloudflare"]
        Proxy["Render proxies"]
        App["Express application"]
        Uploads[("public/uploads<br/>local disk")]
    end

    subgraph Z3["Third-party services"]
        Firebase["Firebase Authentication"]
        Neon[("Neon PostgreSQL")]
        Maps["Google Maps embed"]
    end

    subgraph Z4["Development"]
        Dev["Developer machine"]
        GitHub["GitHub repository"]
    end

    Browser -- "B1: HTTPS forms and cookie" --> Cloudflare
    Cloudflare --> Proxy
    Proxy -- "HTTP" --> App
    App -- "writes files" --> Uploads
    App -- "B2: HTTPS credentials and tokens" --> Firebase
    App -- "B3: TLS SQL queries" --> Neon
    Browser -- "B4: loads iframe" --> Maps
    Dev -- "B5: git push" --> GitHub
    GitHub -- "B5: deploy after CI checks" --> App
```

| Boundary | Crossing | Main concern |
|---|---|---|
| **B1** | Browser to application | All input is untrusted. Every request must be authenticated, authorized, and validated by the server. |
| **B2** | Application to Firebase | The service-account key grants administrative control of the Firebase project. |
| **B3** | Application to database | The connection string grants access to all stored personal data. |
| **B4** | Browser to third-party content | Third-party content runs in the visitor's browser. The page loads no third-party scripts: the Content Security Policy allows scripts only from the site itself, and only Google Maps as a frame (T-31, T-32). |
| **B5** | Developer to production | Code and dependencies reach production, so a compromise here bypasses all runtime controls. Branch protection lets changes in only through pull requests whose CI checks pass (T-42). |

## 3. Assets

| ID | Asset | Where it lives | Most important property |
|---|---|---|---|
| A1 | User personal data: names and emails | Neon, Firebase | Confidentiality |
| A2 | User passwords | Firebase only | Confidentiality |
| A3 | Session cookies | `session` browser cookie, a Firebase session cookie | Confidentiality, authenticity |
| A4 | Report content and status history | Neon | Integrity |
| A5 | Uploaded images | `public/uploads` | Integrity |
| A6 | Firebase service-account key | `.env`, Render environment, `src/FirebaseService.json` locally | Confidentiality |
| A7 | Database connection string | `.env`, Render environment | Confidentiality |
| A8 | Admin role | `users.role_id` in Neon | Integrity |
| A9 | Service availability | Render, Neon, Firebase | Availability |
| A10 | Source code and dependencies | GitHub, npm | Integrity |

A1 is personal data under the GDPR, so a leak is a legal issue as well as a technical one.

## 4. Threat actors

| Actor | Access | Likely goal |
|---|---|---|
| Anonymous visitor | Any public route | Vandalise reports, harvest emails, disrupt the service |
| Registered citizen | Own account | Change or delete the reports of others, become admin |
| Automated bot | Any public route, at volume | Guess passwords, create spam accounts, fill the disk |
| Network attacker | Traffic between the user and the service | Read or alter traffic |
| Supply-chain attacker | A dependency, a GitHub Action, or embedded third-party content | Run code in the application, the build, or the browser |
| Developer, by mistake | Repository and secrets | Accidentally leak a secret, or wipe data with the seed script |

## 5. Entry points

This table shows the protection each route has **today**. "Verified login" means a valid session for a Firebase account whose email address is verified. The profile is matched by Firebase ID, and created on first use. Every `POST` also needs a valid CSRF token, or it is refused with 403 (T-30).

| Route | Login required | Permission check | Notes |
|---|---|---|---|
| `GET /`, `/sign_in`, `/sign_up`, `/graph` | No | Not needed | Public pages |
| `GET /api/stats` | No | Not needed | Totals only, no personal data |
| `GET /report` | No | Not needed | Form only, submission requires login |
| `GET /track` | No | Not needed | Lists 20 reports per page, without author data (T-29) |
| `GET /profile` | Verified login | Not needed | Shows static content |
| `POST /submit-report` | Verified login | Not needed | One JPEG, PNG, or WebP image of at most 5 MB, checked by content. At most 20 reports per IP address per hour |
| `GET /track/:id/edit` | Verified login | Author or admin | Fixed in Step 2 (T-20) |
| `POST /track/:id/edit` | Verified login | Author or admin | Fixed in Step 2 (T-20) |
| `POST /track/:id/delete` | Verified login | Author or admin | Shares the edit check |
| `GET /admin/report-stats` | Verified login | Admin only | Fixed in Step 2 (T-21) |
| `GET /admin/analytics` | Verified login | Admin only | Returns names and emails, so admin only (T-21) |
| `POST /api/register` | No | Not needed | Verification email sent. At most 5 registrations per IP address per hour |
| `POST /api/login` | No | Not needed | Generic error message. At most 10 failed logins per IP address in 15 minutes |
| `POST /api/logout` | No | Not needed | Revokes the session at Firebase |
| `POST /api/reset-password` | No | Not needed | Same notice whether or not the account exists. At most 5 reset emails per IP address per hour |

## 6. Threats by layer

### 6.1 Physical layer

The application runs entirely on managed cloud services, so there is no server hardware to protect. The remaining physical risk is the developer's own laptop.

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-01 | Theft or loss of the developer laptop exposes `.env` and `src/FirebaseService.json` in plaintext | I | A6, A7 | Medium | Open | Disk encryption and screen lock on the machine, keys can be rotated |
| T-02 | Physical compromise or failure at a provider data centre | T, D | A1, A4, A9 | Low | Accepted | Provider responsibility |

### 6.2 Network layer

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-03 | Volumetric denial-of-service attack on the public service | D | A9 | Medium | Accepted | Handled at the provider edge, see section 8 |
| T-04 | Direct connection attempts to the database from the internet using stolen or guessed credentials | S, I | A1, A7 | Medium | Open | Strong generated password, check the Neon IP allow list option |

### 6.3 Transport layer

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-05 | Traffic interception between the browser and Render | I, T | A1, A2, A3 | Low | Mitigated | Render serves HTTPS. HSTS is still missing, see T-06 |
| T-06 | HTTPS downgrade, because there was no HSTS header. **Fixed:** every response sends HSTS for one year, and the session and CSRF cookies are marked `Secure` whenever the request reached Render over HTTPS. [`security-headers.js`](../../src/middleware/security-headers.js), tested in [`security-headers.test.js`](../../tests/Jest/security-headers.test.js) | I, S | A3 | Medium | Mitigated | Step 6 |
| T-07 | Traffic interception between the application and Neon | I, T | A1, A7 | Low | Mitigated | `sslmode=require` and `channel_binding=require` |
| T-08 | Traffic interception between the application and Firebase | I, T | A2, A3 | Low | Mitigated | The Firebase SDKs use HTTPS |

### 6.4 Application layer

**Authentication and sessions**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-09 | Account takeover by email: users are matched by email and `email_verified` is never checked, so registering a seeded address in Firebase gives that user's role, including admin. Confirmed on 2026-11-19: the shared database held a seeded admin with no Firebase account. **Fixed:** profiles are matched by Firebase ID (now unique), a verified email is required, and an email clash with an existing profile is refused rather than linked. The seed no longer creates admins. [`user-profile-service.js`](../../src/services/user-profile-service.js), [`middleware/index.js`](../../src/middleware/index.js), tested in [`user-profile-service.test.js`](../../tests/Jest/user-profile-service.test.js) | S, E | A1, A4, A8 | High | Mitigated | Step 2 |
| T-10 | One shared Firebase client on the server meant simultaneous requests could act on the wrong user. **Fixed:** the server no longer uses the client SDK. Each sign-in, sign-up, and email request is its own REST call. [`firebase-identity.js`](../../src/services/firebase-identity.js), tested in [`firebase-identity.test.js`](../../tests/Jest/firebase-identity.test.js) | S, T | A3 | High | Mitigated | Step 3 |
| T-11 | Password guessing and credential stuffing, because login had no rate limit. **Fixed:** 10 failed logins per IP address in 15 minutes, on top of Firebase's own protection. Credential stuffing from many addresses is only slowed, not stopped. [`rate-limits.js`](../../src/middleware/rate-limits.js), tested in [`rate-limits.test.js`](../../tests/Jest/rate-limits.test.js) | S | A2, A3 | High | Mitigated | Step 6 |
| T-12 | A stolen token stayed valid after logout, because logout only cleared the browser cookie. **Fixed:** sessions are one-day Firebase session cookies, logout revokes them at Firebase, and every request checks for revocation. [`session-service.js`](../../src/services/session-service.js), tested in [`auth.test.js`](../../tests/Jest/auth.test.js) | S | A3 | Medium | Mitigated | Step 3 |
| T-13 | Account enumeration and internal detail exposure through raw Firebase error messages. **Fixed:** login gives one message for a wrong email or password, password reset gives one notice whether or not the account exists, and Firebase codes are never shown. Registration still says when an email is taken, see section 8. [`auth-controller.js`](../../src/controllers/auth-controller.js) | I | A1 | Medium | Mitigated | Step 3 |
| T-14 | Weak passwords, because Firebase accepted 6 characters. **Fixed:** new passwords need at least 12 characters, with no composition rules (NIST SP 800-63B). Login still accepts older, shorter passwords so no account is locked out. Firebase's password policy is set to the same minimum in notify mode, which covers passwords set on Firebase's own reset page. [`forms.js`](../../src/validation/forms.js), tested in [`forms.test.js`](../../tests/Jest/forms.test.js) and [`auth.test.js`](../../tests/Jest/auth.test.js) | S | A2 | Medium | Mitigated | Step 5 |
| T-15 | Password hashes were stored in Neon although Firebase handles login, so a database leak exposed more than it needed to. **Fixed:** the column and the bcrypt dependency are removed. [`drop_stored_password_hashes`](../../prisma/migrations/20261120090000_drop_stored_password_hashes/migration.sql) | I | A2 | Medium | Mitigated | Step 3 |
| T-16 | Spam accounts and email flooding through registration and password reset. **Fixed:** 5 registrations and 5 reset emails per IP address per hour. [`rate-limits.js`](../../src/middleware/rate-limits.js) | D, S | A9 | Medium | Mitigated | Step 6 |

**Authorization**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-20 | Any visitor could read the edit form and change any report without logging in (insecure direct object reference). **Fixed:** edit, save, and delete share one check that allows only the author or an admin. [`report-policy.js`](../../src/policies/report-policy.js), [`report-access.js`](../../src/middleware/report-access.js), tested in [`reports.test.js`](../../tests/Jest/reports.test.js) | T, E | A4 | Critical | Mitigated | Step 2 |
| T-21 | Any visitor could call the `/admin/*` routes, and `/admin/analytics` exposed the names and emails of top reporters. **Fixed:** both routes require a verified admin, and the public graph page reads `/api/stats`, which holds no personal data. [`report-statistics.js`](../../src/services/report-statistics.js), tested in [`admin-routes.test.js`](../../tests/Jest/admin-routes.test.js) and [`statistics.test.js`](../../tests/Jest/statistics.test.js) | I, E | A1 | Critical | Mitigated | Step 2 |

**File uploads**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-22 | Stored XSS: `/api/upload` needed no login and accepted any file, so an uploaded `.html` or `.svg` file was served from the application domain and ran as the victim. **Fixed:** the route is removed. The report form accepts only JPEG, PNG, and WebP, detected from the file content, and static files are served with `X-Content-Type-Options: nosniff`. [`image-storage.js`](../../src/services/image-storage.js), tested in [`uploads.test.js`](../../tests/Jest/uploads.test.js) | T, E | A3, A4, A5 | Critical | Mitigated | Step 4 |
| T-23 | Disk exhaustion through uploads. **Fixed:** one image of at most 5 MB per report, held in memory and written only after the whole form is valid. Since Step 6, one client can send at most 20 reports per hour. [`image-upload.js`](../../src/middleware/image-upload.js) | D | A9 | High | Mitigated | Step 4 |
| T-24 | The stored file name kept the user-supplied name, and neither type nor content was checked. **Fixed:** files are saved under a random UUID with an extension chosen from the detected type, and removed again if saving the report fails | T | A5 | Medium | Mitigated | Step 4 |

**Input and output handling**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-25 | SQL injection | T, I | A1, A4 | Low | Mitigated | Prisma parameterises queries. The one raw query takes no user input and uses `$queryRaw`, which sends any value added later as a parameter. IDs from users must match Prisma's format before any query runs |
| T-26 | Stored XSS through report text | T, E | A3 | Low | Mitigated | EJS `<%= %>` escapes output, covered by a test in [`reports.test.js`](../../tests/Jest/reports.test.js) |
| T-27 | Script breakout from unescaped JSON in [`report.ejs`](../../views/report.ejs). The data comes from the seed, not from users. **Fixed:** the JSON is written with every `<` escaped, so no value can end the script. [`script-json.js`](../../src/utils/script-json.js), tested in [`pages.test.js`](../../tests/Jest/pages.test.js) | T | A3 | Low | Mitigated | Step 5 |
| T-28 | Oversized or wrongly typed input, because fields were only checked for being present, and editing a report checked nothing. **Fixed:** every form is checked on the server against one set of rules: required fields, maximum lengths, email format, and ID format. Fields sent twice are refused and fields a form does not define are dropped. [`forms.js`](../../src/validation/forms.js), tested in [`forms.test.js`](../../tests/Jest/forms.test.js) and [`reports.test.js`](../../tests/Jest/reports.test.js) | T, D | A4, A9 | Medium | Mitigated | Step 5 |
| T-29 | Slow pages and memory pressure, because `/track` loaded every report with no paging. **Fixed:** 20 reports per page, loading only the fields the page shows. [`report-listing.js`](../../src/services/report-listing.js), tested in [`reports.test.js`](../../tests/Jest/reports.test.js) | D | A9 | Medium | Mitigated | Step 5 |

**Browser protections**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-30 | Cross-site request forgery on state-changing forms. The session cookie is `SameSite=Lax`, so browsers do not send it on cross-site form posts. **Fixed:** as a second layer, every form carries a signed CSRF token bound to the session (double-submit cookie pattern), and every POST without it is refused with 403. [`csrf-protection.js`](../../src/middleware/csrf-protection.js), tested in [`csrf.test.js`](../../tests/Jest/csrf.test.js) | T, E | A4 | Medium | Mitigated | Step 6 |
| T-31 | No security headers, so there was no Content Security Policy as a second line of defence against XSS, and pages could be framed for clickjacking. **Fixed:** inline scripts and styles moved into files, and a strict Content Security Policy allows code only from this site. `frame-ancestors 'none'` and `X-Frame-Options: DENY` prevent framing. A test fails if any page brings back inline code. [`security-headers.js`](../../src/middleware/security-headers.js), tested in [`security-headers.test.js`](../../tests/Jest/security-headers.test.js) and [`inline-code.test.js`](../../tests/Jest/inline-code.test.js) | T, I | A3 | High | Mitigated | Step 6 |
| T-32 | Chart.js loaded from a CDN with no integrity hash, so a compromised file would have run on the page. **Fixed:** Chart.js is installed from npm, pinned in `package-lock.json` with its integrity hash, and served by the application. The Content Security Policy blocks scripts from any other site | T, E | A3 | Medium | Mitigated | Step 6 |

**Errors, logging, and privacy**

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-33 | Stack traces could reach users, because there was no central error handler: broken JSON sent to the login route showed the full trace with server file paths. **Fixed:** one error handler answers every unexpected error with a general page and a short error ID, and logs the details under that ID. Malformed or oversized requests get 400 or 413. [`error-handler.js`](../../src/middleware/error-handler.js), tested in [`error-handler.test.js`](../../tests/Jest/error-handler.test.js) | I | A10 | Medium | Mitigated | Step 7 |
| T-34 | Actions could not be traced: logins, denied access, and report edits left no record, so a user could deny having made a change. **Fixed:** logins, logouts, new accounts, reset requests, refused requests, CSRF and rate-limit refusals, rejected uploads, and every report change are logged as JSON lines with user ID and IP address, never with passwords, tokens, or email addresses. JSON also prevents log injection. The log is not tamper-proof and is kept only as long as Render keeps it, see section 8. [`server-log.js`](../../src/services/server-log.js), tested in [`security-log.test.js`](../../tests/Jest/security-log.test.js) | R | A4 | Medium | Mitigated | Step 7 |
| T-35 | Phone numbers were required at registration but never used, so the application held personal data it did not need. **Fixed:** the field is gone and a migration drops the stored numbers (data minimisation) | I | A1 | Low | Mitigated | Step 5 |

### 6.5 Development and operations

| ID | Threat | STRIDE | Assets | Risk | Status | Fix |
|---|---|---|---|---|---|---|
| T-40 | Known vulnerabilities in dependencies: `npm audit` reported 30 in production dependencies, 4 of them critical. **Fixed:** updates within the allowed ranges and `firebase-admin` 14 leave 4, all high and all in the Prisma CLI, which is accepted in section 8. CI fails on any critical vulnerability, and Dependabot proposes updates every week. [`ci.yml`](../../.github/workflows/ci.yml), [`dependabot.yml`](../../.github/dependabot.yml) | T, E, D | A9, A10 | High | Mitigated | Step 8 |
| T-41 | A secret is committed by mistake. None found in the history so far. **Fixed:** GitHub push protection refuses a push that contains a known kind of secret, GitHub secret scanning reports any that get through, and gitleaks scans the whole history in CI | I | A6, A7 | Medium | Mitigated | Step 8 |
| T-42 | Unreviewed or untested code reaches production, because there was no CI and `main` was not protected. **Fixed:** every pull request runs the tests, ESLint with security rules, `npm audit`, gitleaks, and CodeQL. Branch protection makes `main` accept changes only through pull requests whose checks pass. GitHub Actions are pinned to commit SHAs and have read-only permissions. [`ci.yml`](../../.github/workflows/ci.yml), [`codeql.yml`](../../.github/workflows/codeql.yml) | T | A10 | Medium | Mitigated | Step 8 |
| T-43 | Service-account key misuse. It is long-lived and has broad administrative rights. The key stays outside Git, and the [security overview](README.md#rotation) documents how to rotate it. Its rights cannot be narrowed without giving up the Admin SDK | S, E | A6 | Medium | Open | Rotate if ever exposed |
| T-44 | The seed script deleted all data first, so running it against production destroyed every report and user. Now the reference seed never deletes, and the demo seed needs `--demo`, refuses `NODE_ENV=production`, and replaces only `@example.com` users and their reports. [`seed.js`](../../prisma/seed.js), [`demo-seeding-policy.js`](../../prisma/seeds/demo-seeding-policy.js), tested in [`seed.test.js`](../../tests/Jest/seed.test.js) | T, D | A1, A4 | Medium | Mitigated | Done |
| T-45 | Uploaded files are lost on redeploy if Render storage is not persistent | D | A5 | Medium | Accepted | See section 8 |

## 7. STRIDE coverage

Every STRIDE category is represented at the application boundary (B1). This table shows the highest risk in each category that is still open.

| Category | Worst open example | Risk |
|---|---|---|
| Spoofing | T-43 service-account key misuse | Medium |
| Tampering | None open. The Prisma CLI vulnerabilities are accepted, see section 8 | Low |
| Repudiation | None open. Log retention and integrity are accepted, see section 8 | Low |
| Information disclosure | T-01 theft of the developer laptop | Medium |
| Denial of service | None open at the application. Volumetric attacks are the provider's, see section 8 | Low |
| Elevation of privilege | T-43 service-account key misuse | Medium |

## 8. Accepted risks and shared responsibility

These risks are left in place on purpose, because they are the provider's responsibility or are out of proportion to this project.

| Risk | Reason |
|---|---|
| T-02 data-centre security | Physical security belongs to Render, Neon, and Google. |
| T-03 volumetric attacks | Mitigation happens at the provider edge. Application rate limits (Step 6) only cover abuse at the request level. |
| T-45 upload durability | This affects availability of images, not their confidentiality. Object storage would be the proper fix, and is beyond the Level 1 scope. |
| Prisma CLI vulnerabilities (part of T-40) | `npm audit` reports 4 high vulnerabilities in `effect` and `deepmerge-ts`, which only the Prisma command-line tool uses to read its own configuration while generating the client or running migrations. The code that serves requests (`@prisma/client`) does not contain them, so no visitor can reach them. The fix is Prisma 7, a migration of its own that Dependabot will propose. |
| Log retention and integrity (part of T-34) | Security events go to Render's log, which keeps them only for a limited time and which anyone with access to the Render account could read. An append-only audit table or an external log service would be stronger, and is beyond the Level 1 scope. |
| No multi-factor authentication | Firebase can provide it, but it adds significant work for a project of this size. |
| Registration reveals taken addresses (part of T-13) | A person registering must be told that their address already has an account. Hiding it would need an email-based sign-up flow. Rate limits in Step 6 slow down anyone testing many addresses. |
| One shared Firebase project for development and production | Accounts created while testing locally also exist for the live site. A second Firebase project would separate them, at the cost of more setup. |
| Dependence on third parties | The application relies on the security of Render, Neon, Firebase, and npm. Step 8 reduces this risk but cannot remove it. |

## 9. Assumptions to verify

These could not be confirmed from the repository, because they are settings in external dashboards.

- [x] `NODE_ENV=production` is set on Render. Stack traces no longer depend on it, since the application has its own error handler (T-33), but Express and EJS run faster with it.
- [x] Whether the deployed database was seeded. **Yes**: it held three example users, one of them an admin with no Firebase account (T-09). The site was not running, and all other data was test data from the developer.
- [x] Whether the local `.env` and the deployed service share one database. **Yes**: both used the same Neon branch. A separate development branch is being created so local work never touches production.
- [ ] Email enumeration protection is enabled in Firebase Authentication (T-13).
- [ ] Whether Render storage for this service is persistent (T-45).
- [ ] Which IP addresses Neon accepts connections from (T-04).
- [ ] The database role used by the application has only the privileges it needs.
- [ ] The developer laptop uses disk encryption (T-01).
- [x] On Render, `req.ip` is the visitor's own address and not that of a proxy (T-11, T-16). **Not at first**: with one trusted proxy, the log showed private `10.x` addresses that changed between requests, so the rate limits counted Render's proxies, not visitors. Measured: Cloudflare and two Render proxies stand in front of the app. With `TRUST_PROXY_HOPS=3`, the log shows the visitor's real address, also when a request sends a fake `X-Forwarded-For`.
- [x] `CSRF_SECRET` is set on Render to its own random value, different from the one in the local `.env` (T-30).
- [x] GitHub secret scanning and push protection are enabled for the repository (T-41).
- [x] Branch protection on `main` requires pull requests, requires the CI and CodeQL checks to pass, and blocks force pushes (T-42). **Yes**: the ruleset "Protect main" is active, with the five checks and the CodeQL results required.
- [x] Render runs Node 22, as `package.json` requires. The deploy log shows Node.js 22.23.5.
