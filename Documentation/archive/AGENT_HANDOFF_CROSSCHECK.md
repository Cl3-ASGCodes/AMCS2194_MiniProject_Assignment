# Agent Handoff: Cross-Check Findings and Work Items

> **Archived / superseded:** historical cross-check only. Do not use as current branch, status, or implementation guidance.

Generated: 2026-11-21
Project: ACG Platform (AMCS2194 mini project)
Source: cross-check of `PROGRESS_HANDOFF.md` (2026-11-21) against the API contract, the Module Validation Specification, and the earlier backend work.
Your scope: M4 (subscriptions/payments), M5 (feed), M6 (forum), M8 (admin/ads), profile skins, multi-currency payment routing. Modules M1, M2, M3, M7, landing page and personal messaging belong to other people and are out of scope here.

> **Important:** the person who wrote this cross-check only had the text of `PROGRESS_HANDOFF.md`. They never saw the repository. Every file path and line number below comes from that text and is **unverified** until you open the file. Treat each finding as a hypothesis to confirm or refute, and report which.

---

## 0. Rules of engagement (read first)

1. **Do not stash, reset, switch branches, or commit** unless the user explicitly asks. The worktree is on `Cl3-branch` at `062964d` with 102 modified or untracked paths and **nothing committed**.
2. Target branch for finished work is **`dev`**, not `Cl3-branch`. Do not merge or push anything yourself.
3. Integration tests must run inside the backend container:
   `docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npm test -- --runInBand`
   Never run `npm run test:integration` on the host (it fails environment validation).
4. API contract: base `/api/v1`; success `{ data, meta? }`; error `{ error: { code, message, requestId, details? } }`; bearer JWT; camelCase fields.
5. Frontend `unwrap()` returns `response.data`, so detail and edit callers must use `result?.data || result`.
6. JWT role stays `user` or `admin`. Grants in `user_roles` decide the effective role. Effective roles: `user`, `creator`, `moderator`, `admin`, `post_moderator`, `forum_moderator`, `forum_owner`.
7. `PageState` hides children visually but evaluates JSX children eagerly, so optional chaining is required inside them.
8. Dev role switcher is allowed only when `NODE_ENV !== 'production' && REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1'`. `.env:42` sets it to `0`.
9. Webhook source of truth: `POST /api/v1/payments/webhook`, mounted in `backend/src/app.js` before the JSON parser.
10. Read-only commands are always fine. Anything that changes the repo, database schema or seed data: say what you changed in the report.

## 1. Baseline (reported, not re-run)

| Check | Reported result |
|---|---|
| Backend lint | 0 errors, 1 warning (`backend/src/services/notify.js:6`) |
| Backend unit | 5 suites, 30 passed; 10 suites / 30 tests skipped by design (they need the database) |
| Backend integration | 16 suites, 65 passed |
| Frontend tests | 21 suites, 61 passed |
| Production build | Compiled successfully |
| `TEST_CASES.md` matrix | 329 cases: 116 pass, 0 fail, **213 not run** |

Arithmetic check: 30 unit + 35 integration-only = 65 backend tests; 5 + 11 = 16 suites. Consistent.

Re-run to confirm the baseline before changing anything:

```bash
cd backend && npm run lint
cd backend && npm test -- --runInBand
docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npm test -- --runInBand
cd frontend && CI=true npm test -- --watchAll=false
cd frontend && npm run build
git diff --check
```

If any number differs from the table, stop and report it before continuing.

## 2. What the cross-check found

### Matches the contract
Response and error envelopes, camelCase, webhook mount order, test-count arithmetic, `hasRole` failing closed when grants are missing.

### Conflicts to resolve
- **Roles.** Earlier backend work used a `requireRole` that reads the JWT role. With grant-based roles that would reject a legitimate `moderator` or `forum_moderator`. Confirm every protected route uses effective roles read server-side.
- **Endpoint names.** The validation spec guessed `/payments/connect`, `/subscriptions/checkout`, `/tips/checkout`. The real code uses `/purchases/...` and `services/payments.js`. The spec must be rewritten from the real routes.
- **Schema.** `user_roles` is a new table. Confirm migration, ERD entry and seed.

### Gaps against the definition of done
- 213 of 329 test cases not run.
- Integration tests use `ACG_TEST_DB=dev`, which may mean the shared dev database.
- `NotificationBell` uses raw API calls without error handling.
- Dev role switcher and dev-token route not proven absent in production.
- Deliverables smoke tester, responsive and keyboard checks not re-driven.

## 3. Work items

Priority: **P0** do first, **P1** before sign-off, **P2** nice to have. "Done when" is the acceptance test.

### T0 (P0, human action): safety copy of uncommitted work
Ask the user to confirm these exist before you edit anything. They do not change the repo:

```bash
git diff HEAD > ~/acg-wip.patch
git ls-files --others --exclude-standard | tar -czf ~/acg-untracked.tgz -T -
```

**Done when:** both files exist and are non-empty. Do not proceed to code changes without this or an explicit user waiver.

### T1 (P0): effective-role enforcement audit (backend)
1. List every route that requires a role (`requireRole`, `MODERATION_ROLES`, grant checks). Produce a table: route, method, allowed effective roles, where it is enforced.
2. Confirm enforcement uses the effective roles loaded server-side from `user_roles`, never the token role alone and never client-supplied grants.
3. Scoped roles (`forum_moderator`, `forum_owner`, `post_moderator`): confirm the grant's scope (which forum or post area) is checked against the target resource.

**Tests to add (integration):**

| Case | Expected |
|---|---|
| User with no grants calls a moderation route | 403 |
| `forum_moderator` of forum A moderates a thread in forum A | 200 |
| Same user moderates a thread in forum B | 403 (this is the scope or IDOR check) |
| `post_moderator` calls forum moderation | 403 |
| Token role `user` but grant `moderator` | Allowed where moderator is allowed |
| Grant revoked, token still valid | Denied on next request |
| `admin` | Allowed everywhere admin is listed |

**Done when:** the table is in the report, the cases pass, and any route using the token role alone is fixed or listed as a defect.

### T2 (P1): one source of truth for moderation roles
`MODERATION_ROLES` exists in the frontend (`frontend/src/auth/AuthContext.js`) and the handoff implies a backend equivalent. Confirm both lists are identical, or derive one from the other (for example a backend endpoint or shared constant).

**Done when:** a test fails if the two lists diverge, or the duplicate is removed.

### T3 (P1): `user_roles` migration, ERD, seed
Check the table exists in a migration (or schema file), has foreign keys and a sensible unique key (user, role, scope), is in the ERD document, and is in seed data.

**Done when:** a fresh database built only from migrations plus seeds supports every role in section 0, rule 6.

### T4 (P0): `GET /api/v1/purchases/quote` at the HTTP level
Existing coverage is service-level only. Add integration tests with supertest or curl:

| Request | Expected |
|---|---|
| No token | 401 |
| Missing `amount`; `abc`; `0`; `-5`; `NaN` | 400 `VALIDATION` with the field in `details` |
| More than 2 decimals; absurdly large amount | 400 |
| Currency not 3 letters, or unsupported | 400 |
| Country lowercase, 3 letters, or unknown | 400 |
| `JPY` with `amount=1000` | Fee computed in yen, not multiplied by 100 (zero-decimal currency) |
| Valid `amount=10&currency=USD&country=MY` | 200 and a total equal to what checkout later charges |
| Calls beyond the strict limit | 429 `RATE_LIMITED` |

```bash
curl -H "Authorization: Bearer <token>" 'http://localhost:5000/api/v1/purchases/quote?amount=10&currency=USD&country=MY'
```

Also verify the **checkout** endpoint recomputes the amount from the database and ignores any amount the client sends (a quote must never be trusted at charge time). Platform fee reference: 6 percent in minor units (1000 cents gives 60, 999 gives 60, 1 gives 0), unless the code configures otherwise; report the real rule.

**Done when:** all rows pass and the tampered-amount case proves the server value wins.

### T5 (P1): `NotificationBell` error handling
Current state per the handoff: raw API calls, no toggle or mark-read error handling.
1. Route calls through the shared API client so expired access tokens refresh.
2. Catch failures on load, toggle and mark-all-read; show a visible, translated error.
3. Add tests: list fails, mark-read fails, 401 followed by successful refresh and retry.

**Done when:** no unhandled promise rejection occurs when the API fails, and the tests cover the three cases.

### T6 (P0): dev tooling must not exist in production
1. Backend: start with `NODE_ENV=production` and request the dev-token route and any other dev-only route. Expected 404 (or the module not loaded).
2. Frontend: build with the production setting, search the bundle for the role-switcher strings. Remember `REACT_APP_` variables are fixed at build time; a build made with `REACT_APP_ENABLE_DEV_ROLE_SWITCHER=1` must be rejected.
3. Confirm `.env:42` is `0` and that the example env file does not default it to `1`.

**Done when:** all three checks pass and the evidence (commands and output) is in the report.

### T7 (P1): isolate the test database
`ACG_TEST_DB=dev` appears to run integration tests against the dev database.
1. Determine what it actually does and report it.
2. If tests write to the shared dev database, move them to a dedicated database (for example `acg_platform_test`) built from the migrations, truncated or rebuilt per run.
3. Make sure tests never delete or alter seeded dev accounts.

**Done when:** running the integration suite twice in a row leaves the dev database unchanged (compare row counts before and after), or the risk is documented and accepted by the user.

### T8 (P1): close the 213 not-run test cases
1. Group the 213 by module (M4, M5, M6, M8, extras) and by type (automated, manual).
2. Automate what can be automated; run the rest manually.
3. Each case ends as Pass, Fail (with a defect note), or Skip with a written reason. No silent "not run".
4. Update `TEST_CASES.md` only with evidence; do not change counts by estimation.

**Done when:** the matrix has no "not run" rows, or each remaining one has an explicit user-approved reason.

### T9 (P1): manual and browser checks not yet re-driven
- Checkout preview updates with debounce and shows the quote.
- Pagination: first page, last page, out-of-range page.
- Forgot, reset and resend buttons show the busy label and are disabled while sending.
- Responsive at 360, 768 and 1280 px (no horizontal scroll, controls reachable).
- Keyboard-only navigation through login, checkout and a forum thread.
- Run the deliverables smoke tester end to end.
- Verify scoped forum roles and `/moderation` with real dev tokens and grants.

**Done when:** each item is recorded as pass or fail with a note or screenshot.

### T10 (P1): update the validation spec
The Module Validation Specification (a separate document) lists proposed endpoints. Rewrite its sections for M4, M5, M6 and M8 from `GET /api/v1/docs.json` (real route list), update the role model (seven effective roles, grants, scope), and mark sections for modules owned by teammates (artwork, reader, reports, chat) as not applicable.

**Done when:** every route in the spec exists in the OpenAPI output and vice versa for your modules.

### T11 (P2): lint warning
Fix the pre-existing warning at `backend/src/services/notify.js:6`.

### T12 (P2, human-approved only): commit plan
Prepare, but do **not** execute, a proposal that splits the 102 paths into logical commits on `dev` (backend schema and migrations, payments and purchases, feed, forum, admin and roles, frontend by feature, tests, documentation). Wait for explicit approval.

## 4. Report back format

Reply with one section per task ID:

```
T4: DONE | PARTIAL | BLOCKED
Evidence: commands run and key output lines
Findings: confirmed or refuted hypotheses (with file:line)
Changes: files touched (or "none")
Open questions: ...
```

End with the updated baseline table (section 1) and the number of test cases still not run.

## 5. Unverified assumptions in this document

- All file paths and line numbers come from the earlier handoff text.
- The 6 percent platform fee and the strict rate limit values come from earlier backend design, not from the current code.
- Whether `ACG_TEST_DB=dev` means the shared dev database is inferred from the name.
- Whether `NotificationBell` bypasses the shared API client is inferred from the phrase "raw API calls".
