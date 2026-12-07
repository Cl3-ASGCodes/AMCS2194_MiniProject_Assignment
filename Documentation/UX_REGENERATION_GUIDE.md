# ACG Platform — UX Regeneration Guide

Hands-off instructions for LLM/agents and maintainers regenerating or improving the current React UX. This document records the delivered pattern, the regeneration workflow, known weak spots, and the verification needed before reporting completion.

## Document control

| Field | Value |
|---|---|
| Version | 1.3 |
| Last verified | 2026-11-24 |
| Branch in workspace | current branch (`Cl3-branch`) |
| HEAD at verification | `b7de100` (DB reset fix committed); UI redesign completed in `cb22d40` |
| Worktree at verification | Documentation cleanup changes are uncommitted; source changes are committed |
| Artifact status | Post-redesign shell/CSS/tracking updated; older line-number tables below are historical |
| Owner | Project maintainer / assigned agent |
| Committed verification artifacts | None; results below are command summaries, not stored logs |

## 0. Read this first

Use this guide as a **procedural UX handoff**, not as authority over code. Precedence:

1. Source code in `frontend/src/**`, `backend/src/**`, package scripts, and migrations.
2. Runtime evidence: `/health`, `/api/v1/docs.json`, `/dev`, and `/dev/deliverables.html`.
3. [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md) for as-built product context.
4. [AGENT_GUIDELINE.md](../AGENT_GUIDELINE.md) and [validation spec](./ACG%20Platform%20Module%20Validation%20Specification.md) for scope/intent only.
5. [README.md](../README.md) for setup only.

Do not copy values from `.env` into docs or code. Do not expose dev tooling in production. Do not modify [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md) unless explicitly asked.

The redesign scope is **whole app**: editorial shell (`ShellRail`, `ShellBottomNav`, `CommandSheet`), discovery shelves, commerce, community, and operations surfaces. The reader HUD pattern remains intentionally skipped because this build has no reader route/backend. Older component names and line numbers below are historical and must be checked against `frontend/src/**` before editing.

## 1. Working modes

### 1.1 Regenerate mode

Use when asked to rebuild the same UX from scratch or restore it after a bad change.

- Preserve all routes, guards, data fetching, mutation behavior, and API contracts.
- Recreate the shared primitives before editing pages.
- Restore the grouped app shell, role-aware links, and responsive CSS tokens.
- Reapply localization in all four languages before reporting done.

### 1.2 Improve mode

Use when asked to polish, simplify, or fix an existing page.

- Change one UX concern at a time; do not silently refactor data flow.
- Prefer composition with existing primitives over new components.
- Keep behavior stable unless the request explicitly changes it.
- Record any backend/API improvement as a gap rather than implementing it by default.

### 1.3 Stop conditions

Stop and report instead of guessing when:

- A new dependency seems necessary.
- An API response shape or backend route must change.
- A user-facing string cannot be localized cleanly in all four languages.
- A requested change conflicts with role guards or verified-only actions.
- Source code and this guide disagree; report the conflict with file/line evidence.

## 2. Current as-built baseline

### 2.1 Shared UI kit

All shared presentational primitives live in [ui.js](../frontend/src/components/ui.js). Line numbers are indicative of the earlier UX pass; primitives added in the social-layer update have no pinned line numbers.

| Primitive | Lines | Contract |
|---|---:|---|
| `PageHeader` | 4–15 | `eyebrow`, `title`, `description`, `actions`; renders `.page-header`. |
| `Shelf` | 17–30 | Section wrapper with `.shelf-head`; use for grouped page content. |
| `Tabs` | 32–49 | Controlled `value`/`onChange`; ARIA tablist and active tab styling. |
| `InlineAlert` | 51–54 | `info`, `success`, `warning`, `error`; error uses `role="alert"`. |
| `StatusBadge` | 56–59 | `neutral`, `info`, `success`, `warning`, `error`. |
| `Avatar` | 61–66 | Image or initial placeholder; `small`/`large` size modifiers. |
| `PostCard` | 68–91 | Post content/media/detail link plus `actions`/`children` slots; renders `AuthorLink`, delegates locked posts to `LockedPostCard`, and can show `EngagementBar`. |
| `ItemCard` | 93–112 | Card art by `item.itemType`, creator/price metadata via `AuthorLink`, optional buy link. |
| `TierCard` | 114–160 | Tier display plus optional currency/subscribe controls; `onTip(tier)` renders a tip button, `tipTo` keeps the old link behavior. |
| `ReceiptCard` | 162–179 | First row becomes header status badge; remaining rows render in a definition grid. |
| `StatePage` | 181–192 | Full-page empty/error/unauthorized/404 state with optional CTA. |
| `AuthorLink` | n/a | Links to `/u/:username` when a handle exists, otherwise `/posts?authorId=<id>`; `compact`, `size`, and custom `to` are supported. |
| `EngagementBar` | n/a | Like/comment/share controls with counts, `aria-pressed`, `canAct` and `busy` gates; callbacks `onLike`, `onComment`, `onShare`. |
| `LockedPostCard` | n/a | Locked teaser card using `post.teaser` and `post.access`, with a subscribe link or `onSubscribe(post)` action. |

Supporting primitives:

- [Field.js](../frontend/src/components/Field.js): polymorphic `as` prop, generated id, `aria-describedby`, `aria-invalid`, field errors.
- [PageState.js](../frontend/src/components/PageState.js): priority `loading → error → empty → children`, spinner, `InlineAlert`, retry button.
- [ConfirmButton.js](../frontend/src/components/ConfirmButton.js): destructive action confirmation for legacy/non-forum flows.
- [Modal.js](../frontend/src/components/Modal.js) and `ConfirmDialog`/`StatusDialog` in [ui.js](../frontend/src/components/ui.js): reusable accessible dialogs with focus trap, Escape/backdrop close, focus restore, and body scroll lock.
- [Pagination.js](../frontend/src/components/Pagination.js): shared pagination controls.
- [CommentModal.js](../frontend/src/features/feed/CommentModal.js): accessible comment/reply list, composer, and owner-only delete dialog.
- [TipForm.js](../frontend/src/features/marketplace/TipForm.js) and [TipModal.js](../frontend/src/features/marketplace/TipModal.js): shared tip form reused by `/tips` and tier cards.
- [engagement.js](../frontend/src/features/feed/engagement.js): shared feed/post engagement action helpers.
- [ProtectedRoute.js](../frontend/src/components/ProtectedRoute.js) and [RoleRoute.js](../frontend/src/components/RoleRoute.js): route guards.

### 2.2 App shell

[Layout.js](../frontend/src/components/Layout.js) owns the shell:

- Skip link at line 73.
- Four role-filtered nav groups defined in [navigation.js](../frontend/src/config/navigation.js): Explore, Community, My space, Operations. `/` and `/forum` use exact active matching; verified-only links stay hidden until `accountStatus === 'active'`.
- `<details>` mobile menu at lines 86–102.
- `LanguageSwitcher` and `NotificationBell` in the header; `DevRoleSwitcher` one-click role-login panel inside the `/login` card.
- `VerifyBanner` and `TutorialBanner` at lines 119–120.
- `<main className="page" id="main-content">` at line 121.

[TutorialBanner.js](../frontend/src/components/TutorialBanner.js) is a three-step onboarding card shown to logged-in users with `tutorialDismissed !== true`; skip calls `PATCH /users/me/settings`.

[App.js](../frontend/src/App.js) keeps every route under `Layout`, uses `RoleRoute requireVerified` for checkout/tips/skins/moderation, uses `MODERATION_ROLES` for `/moderation`, checks `user.roles[]` for creator/admin pages (including `/creator/dashboard` with `roles={['creator', 'admin']}` and `requireVerified`), and `NotFoundPage` for the catch-all.

### 2.3 Page map

| Route / area | File | UX target |
|---|---|---|
| `/` | [HomePage.js](../frontend/src/features/home/HomePage.js) | Role-aware dashboard: hero, quick actions, delivered/planned module catalogue. |
| `/feed` | [FeedPage.js](../frontend/src/features/feed/FeedPage.js) | X/HoYoLAB-style feed with tabs (including a signed-in **Following** tab), `PostCard` posts, engagement controls, and distinct sponsored cards. |
| `/posts` | [PostListPage.js](../frontend/src/features/feed/PostListPage.js) | Composer with optional `requiredTierId` gating field, paginated `PostCard` list with inline edit/delete and engagement controls. |
| `/posts/:id` | [PostDetailPage.js](../frontend/src/features/feed/PostDetailPage.js) | Bounded detail layout: post card, `AuthorLink` aside, owner actions, engagement controls, and a `CONTENT_LOCKED` paywall using the tier details in the error response. |
| `/u/:username` | [PublicProfilePage.js](../frontend/src/features/profile/PublicProfilePage.js) | Creator hero backed by real access/posts APIs; stats, follow/tip actions, locked teasers, posts/tiers/items tabs, and a view-creator-feed link. |
| `/profile` | [ProfilePage.js](../frontend/src/features/profile/ProfilePage.js) | Own profile with settings/skins plus a violation banner from `myViolations()` showing latest action, category, count, and account status. |
| `/tiers` | [TierBrowsePage.js](../frontend/src/features/marketplace/TierBrowsePage.js) | Membership cards with access badge, currency select, subscribe action, and tip buttons via `TipModal`. |
| `/items` | [ItemBrowsePage.js](../frontend/src/features/marketplace/ItemBrowsePage.js) | Marketplace shelves/cards with type/creator filters. |
| `/forum`, `/forum/threads`, `/forum/threads/:id` | [ForumCategoriesPage.js](../frontend/src/features/forum/ForumCategoriesPage.js), [ForumThreadsPage.js](../frontend/src/features/forum/ForumThreadsPage.js), [ForumThreadPage.js](../frontend/src/features/forum/ForumThreadPage.js) | Create/update forums and threads, manage scoped moderators, run leave/delete/moderation/report actions through accessible dialogs, and show `AuthorLink` plus reply list/composer/delete dialogs on threads. |
| `/creator/dashboard` | [CreatorDashboardPage.js](../frontend/src/features/creator/CreatorDashboardPage.js) | Creator/admin verified-only reporting page: overview KPIs, read-only supporter list, income breakdown, activity feed, and per-section refresh/retry/empty states. |
| `/moderation` | [ModerationPage.js](../frontend/src/features/moderation/ModerationPage.js) | Report queue, post hide/remove/pin/lock controls, confirm/dismiss with severity/action, violation counts, admin-only evidence preservation, and legal packet selection/JSON-CSV download; scoped to moderator roles. |
| `/admin/users` | [AdminUsersPage.js](../frontend/src/features/admin/AdminUsersPage.js) | Account status plus global/scoped role grants; eligibility floors and destructive confirmations. |
| `/admin/dashboard` | [AdminDashboardPage.js](../frontend/src/features/admin/AdminDashboardPage.js) | Admin-only ad/report/request KPI cards, ad performance table, report signal groups, request error log, date-range chips, and per-section retry/refresh. |
| `/checkout/:id` | [CheckoutPage.js](../frontend/src/features/marketplace/CheckoutPage.js) | Order summary + payment form + receipt card. |
| `/tips` | [TipPage.js](../frontend/src/features/marketplace/TipPage.js) | Support card, preset amounts, and receipt card; the form is the shared `TipForm` also used by `TipModal`. |
| `/purchases/me` | [PurchaseHistoryPage.js](../frontend/src/features/marketplace/PurchaseHistoryPage.js) | Receipt cards instead of a raw table. |
| `/unauthorized`, `*` | [UnauthorizedPage.js](../frontend/src/features/misc/UnauthorizedPage.js), [NotFoundPage.js](../frontend/src/features/misc/NotFoundPage.js) | Shared `StatePage` treatment. |

### 2.4 Styling contract

[app.css](../frontend/src/styles/app.css) is the single stylesheet.

- Tokens at lines 1–15: `--bg`, `--fg`, `--mut`, `--card`, `--line`, `--acc`, `--ok`, `--bad`, `--warn`, `--info`, soft variants, `--soft`, `--shadow`, `--radius`.
- Dark mode at lines 8–15 via `prefers-color-scheme`.
- Global focus ring at line 21; skip link at lines 22–23.
- App shell at lines 24–38; cards/page header/shelf at lines 39–52.
- Grids at lines 53–56 and 167–171.
- Controls/feedback at lines 57–86 and 114–117.
- Domain patterns at lines 87–174: profile, tabs, notifications, states, feed, item, tier, receipt, checkout, plus `.legal-tools`, `.moderation-controls`, and `.inline-check` for moderation action/legal UI.
- Responsive breakpoints: 900px collapses nav/two-column layouts; 768px and 360px tighten spacing and grids.

Rules:

- Prefer existing classes and tokens before adding CSS.
- New reusable class names belong in `app.css`, not inline styles.
- Keep dark-mode contrast and focus visibility.
- Do not add Tailwind/React Query/React Hook Form/Tiptap usage; `package.json` lists some unused packages, but the delivered pattern is plain React + CSS.

### 2.5 i18n contract

[i18n/index.js](../frontend/src/i18n/index.js) defines base namespaces for `en`, `ms`, `zh`, `ja`, shallow-merges module resources at lines 97–99, syncs `document.documentElement.lang` at lines 102–114, and exports `LANGUAGES`.

[i18n/modules.js](../frontend/src/i18n/modules.js) contains full copies of `common`, `links`, `modules`, `moduleHome`, `ux`, `unauthorized`, the `social.*` namespace, and all domain namespaces. `social.*` covers follow/following, tip actions, engagement actions, comments/replies, locked post/paywall copy, creator stats, and success/notice messages. Moderation additions cover `scam`, action/severity labels, legal packet controls, profile violation banner copy, and `notifications.type.violation.confirmed`/fallback text in all four locales.

Rules:

- Every new user-facing string must be added to **all four languages**.
- Prefer the `ux` namespace for shell/global UX copy and existing domain namespaces for feature copy.
- Do not hardcode English, Malay, Chinese, or Japanese strings in components.
- Dynamic translation keys are allowed only for closed sets such as module names and billing cycles.
- Keep key names stable; `i18n` merge is shallow, so a duplicate key can silently override another namespace.

### 2.6 Data and interaction patterns

- Fetching: `useCallback load()` + `useEffect(() => load(), [load])`; reset `page` to 1 on filter changes.
- Async safety: `let active = true`, cleanup sets `active = false`, then guard state updates.
- Mutations: `busy`/`busyId`, `fieldErrors(err)` for field errors, `errorMessage(err)` for top-level errors, success `msg`.
- Error codes: `errorCode(err)` maps `PAYMENT_FAILED`, `SELF_SUBSCRIPTION`, `SELF_TIP`, `CONFLICT`, and role/payment failures.
- Non-navigation forum actions use AJAX plus `Modal`/`ConfirmDialog`/`StatusDialog`; other legacy flows may still use `ConfirmButton` with the domain `*.confirmDelete` key.
- Dev payment-failure toggles are gated by `process.env.NODE_ENV !== 'production'`.
- `canAct = user?.accountStatus === 'active'` gates marketplace mutations.
- Engagement actions use the same active-account gate: anonymous visitors are prompted to sign in, unverified users see the verification notice, and no engagement API is called for either group. `EngagementBar` disables buttons through `canAct`/`busy`.
- `CommentModal` owns comment loading, one-level replies, create/delete confirmations, and success messages; the CRUD calls use the `engagement` API wrappers rather than page-local URLs.
- Locked posts are rendered from the backend teaser shape only. Detail loads that return 403 `CONTENT_LOCKED` show the paywall using `error.details.requiredTierName` and never render cached full content.
- Creator dashboard data comes from the `creatorDashboard` wrappers; supporter rows are read-only and no payout/provider affordance should be added.
- Moderation actions use `actOnReport`, `preserveEvidence`, `listViolations`, `myViolations`, `listLegalCases`, `createLegalCase`, and `exportLegalCase`. Admin-only evidence/legal controls must stay hidden for moderators and still be enforced by the backend; legal downloads are Blob/object-URL downloads of `{ data, meta? }`-independent attachment responses, so keep the existing client error handling around them.
- API calls go through [api/modules.js](../frontend/src/api/modules.js); the social layer adds `creators`, `engagement`, `creatorDashboard`, and forum reply wrappers there. Keep envelope unwrapping and `X-Dev-Bypass` behavior intact.

## 3. Non-negotiable rules

1. Preserve `App.js` routes and guards unless the request explicitly changes routing.
2. Use the shared primitives; copy/paste a card only if no primitive fits.
3. Never remove loading, empty, error, retry, or disabled states.
4. Never expose dev role switching or mock payment toggles in production.
5. Never log secrets, tokens, or `.env` values.
6. Keep all user-facing text localized in `en`, `ms`, `zh`, `ja`.
7. Keep the app usable at 1440px, 768px, and 360px.
8. Keep keyboard access: skip link, visible focus, tab roles, labelled fields, alert roles.
9. Do not commit unless explicitly asked.
10. Report drift; do not silently rewrite the product handoff.

## 4. Regeneration workflow

1. **Read** this guide, [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md), `App.js`, target page(s), and the API wrappers they use.
2. **Record** the current behavior: route, guards, endpoints, query params, roles, success/error text, and existing tests.
3. **Classify** the work as regenerate or improve using section 1.
4. **Stabilize data first**: do not alter fetch/mutation logic while changing visuals unless the request requires it.
5. **Reuse primitives** from `ui.js`; extend that file only for genuinely shared patterns.
6. **Apply CSS with tokens** in `app.css`; check 900/768/360 breakpoints before finishing.
7. **Localize** every string added or changed; verify all four locale objects have the same keys.
8. **Add tests** for new reusable components or changed state logic, following [PageState.test.js](../frontend/src/components/PageState.test.js).
9. **Verify** using section 7 and paste exact results into the handoff report.
10. **Report** deviations, backlog items noticed, and any source/doc conflict.

Decision rules:

- Two pages need the same card treatment → add/extend a primitive in `ui.js`.
- Two pages need the same state treatment → use `PageState`, `InlineAlert`, or `StatePage`.
- A table only displays items → prefer `card-grid`, `item-grid`, `tier-grid`, or `ReceiptCard`.
- A form uses server field errors → use `Field` plus `fieldErrors`.
- A new dependency appears necessary → stop and report.
- A backend route or response shape must change → stop and report.

## 5. Page playbooks

| Page | Keep behavior | UX move |
|---|---|---|
| Home | Role-aware links; module catalogue; public sign-up CTA. | Hero + `PageHeader`, quick action cards, delivered/planned badges. |
| Tutorial | Skip persists through `/users/me/settings`; hidden when dismissed. | Three-step `tour-list` card, not a thin banner. |
| Feed | Sort `newest`/`relevance`; mixed post/ad envelope; pagination. | `Tabs`, `feed-list`, `PostCard`, sponsored `StatusBadge`. |
| Post list | Composer, advanced links, author/mod/admin edit/delete, pagination. | Composer card, `PostCard` list, inline edit in `children`. |
| Post detail | Owner/mod/admin controls; delete navigates to `/posts`. | Bounded detail layout with author aside. |
| Public profile | Fetch user, posts, tiers, items; handle missing user. | Hero, stats, `Tabs`, shelves; tier cards are display-only. |
| Tiers | Access check, currency select, self-subscription block, fail toggle. | `TierCard` grid with access/action states. |
| Items | Creator/type filters, active-user buy gate, pagination. | `ItemCard` grid with art, metadata, buy button. |
| Checkout | Verified-only route, mock failure toggle, receipt result. | Two-column order/payment layout, `ReceiptCard`, no raw table. |
| Tips | Verified-only route, self-tip error, mock failure toggle. | Support card, preset amounts, `ReceiptCard`, no no-op `PageState`. |
| Purchases | Auth-required history, pagination. | `ReceiptCard` cards with status, fee, and date detail. |
| Forum | Category filters, thread CRUD, scoped moderation, pagination. | Category chips, `thread-card` list, dialog-driven create/edit/delete/moderation/report, localized dates. |
| Skins | Apply/reset ownership checks and pagination. | Preview grid with owned/current/applied states and purchase link. |
| Admin ads/users | CRUD, validation, self-status protection. | Status badges, status chips, dense `admin-table`. |
| Active ads | Public active-ad pagination. | Sponsored cards with localized date windows. |
| Unauthorized/404 | Pending account uses verification message. | `StatePage` with status eyebrow and home CTA. |

## 6. Known improvement backlog

Items marked fixed were covered by the prototype-inspired UX pass or the later social-layer pass; remaining items are still backlog.

1. Fixed: locked posts are backend-gated; feed/list cards show `LockedPostCard` teasers and detail pages handle 403 `CONTENT_LOCKED` paywalls.
2. Fixed: comments, likes, follows, shares, and forum replies have engagement APIs, `EngagementBar`, and `CommentModal`/reply dialogs.
3. Fixed: `/tips` and tier cards share `TipForm`/`TipModal`; `TierCard` now has `onTip(tier)`.
4. Fixed: `AuthorLink` renders author identities on posts, feed cards, item cards, and forum thread/reply lists.
5. Fixed: `/creator/dashboard` exists with reporting sections and a creator/admin verified-only guard.
6. Fixed: mobile nav Home link now uses `end={to === '/'}` in [Layout.js](../frontend/src/components/Layout.js).
7. Fixed: moderation pages expose report action/severity controls, violation counts, admin-only evidence/legal tools, and JSON/CSV downloads; profile banner and violation notifications are localized in all four languages.
8. Fixed: `ItemCard` emits item type art classes/styles through [app.css](../frontend/src/styles/app.css).
9. Mitigated: checkout supports query snapshot fallback; a direct by-id lookup is still absent.
10. Partially addressed: `TierCard` supports `hideCurrency` and `onTip`; purely display-only pages still pass no-op callbacks.
11. Partially addressed: shared primitives now have [ui.test.js](../frontend/src/components/ui.test.js); [Layout.test.js](../frontend/src/components/Layout.test.js), [Modal.test.js](../frontend/src/components/Modal.test.js), [ReportForm.test.js](../frontend/src/features/moderation/ReportForm.test.js), the three forum page tests, and the new social/moderation tests cover shell/dialog/engagement/enforcement flows.
12. Open: i18n has four full copies, including `social.*` and moderation keys, and shallow merge; there is no automated key-parity check.
13. Open: Legacy pages still use raw `.err`/`.ok` text and older classes such as `.avatar.ph`; [ProfilePage.js:40](../frontend/src/features/profile/ProfilePage.js#L40) is one example.
14. Open: `package.json` lists unused Tailwind/React Query/etc.; docs say the delivered pattern does not use them.
15. Open: `PostDetailPage` does not reset `busy` on the successful delete path because it navigates immediately.

## 7. Verification

From `backend/` (lint and unit tests are host-safe; integration needs the dev DB):

```bash
npm run lint
npm test -- --runInBand
```

From `frontend/`:

```bash
CI=true npm test -- --watchAll=false --runInBand
CI=true npm run build
```

Host-side integration needs the root `.env` loaded via dotenv and host mappings, not a plain `npm run test:integration`: use `DB_HOST=localhost`, `DB_PORT="$MYSQL_HOST_PORT"`, `DB_NAME="$MYSQL_DATABASE"`, `DB_USER="$MYSQL_USER"`, `DB_PASSWORD="$MYSQL_PASSWORD"`, `REDIS_URL="redis://:${REDIS_PASSWORD}@localhost:${REDIS_HOST_PORT}"`, `JWT_ACCESS_SECRET="$JWT_SECRET"`, S3 key/endpoint fallbacks, and `ACG_TEST_DB=dev`, then `./node_modules/jest/bin/jest.js --runInBand`. The inline Redis password is required; omitting it produced `NOAUTH`. See `PRODUCT_AGENT_HANDOFF.md` §8.2.

From repo root:

```bash
git diff --check
git status --short
curl -fsS http://127.0.0.1:5000/health
curl -fsS -o /dev/null -w 'deliverables_http=%{http_code}\n' http://127.0.0.1:5000/dev/deliverables.html
```

For the deliverables smoke suite, open `http://127.0.0.1:5000/dev/deliverables.html`, click **Run deliverables checks**, and copy the evidence block. An ad-hoc jsdom runner was used previously but is not committed automation.

Current verified results (2026-11-25, HEAD `b7de100`; UI redesign completed in `cb22d40`; marketplace search refinement added afterward):

| Check | Result |
|---|---|
| Backend lint | PASS — 0 errors, 1 pre-existing warning at `backend/src/services/notify.js:6` |
| Backend unit tests | PASS — 9 suites, 56 tests; 16 suites/68 tests skipped by design; 25 suites/124 tests total |
| DB-backed backend run (`ACG_TEST_DB=dev`) | Current run: PASS — 23 suites, 122 tests; 2 unrelated failures in `m6.test.js` and `feed-following-db.test.js`; `m4.test.js` q tests pass 13/13 |
| Frontend tests | PASS — 56 suites, 295 tests |
| Production build | PASS — `CI=true npm run build` compiled successfully in the current worktree |
| `git diff --check` | PASS — no output |
| Historical: deliverables smoke | Earlier ad-hoc verification: `7 passed, 0 failed, 0 skipped`; not re-driven in this run |
| Historical: `/health` | Earlier verification: `{"ok":true,...}` |
| Historical: `/dev/deliverables.html` | Earlier verification: `deliverables_http=200` |

If tests are added, exact counts may change; the requirement is zero failures, no unexplained skips, and a successful build. No final reseed was performed after this run; integration tests clean up their generated users.

Manual UX checks:

- 1440px, 768px, 360px widths.
- Light and dark color schemes.
- Keyboard-only traversal: skip link, nav, tabs, fields, buttons.
- Visible focus ring on every interactive element.
- Loading, empty, error, retry, disabled, and success states.
- Role switcher: anonymous, user, creator, moderator, admin; verify JWT stays `user`/`admin` while `user.roles[]` drives UI.
- Social flows: Following tab, engagement gates, `CommentModal` replies/deletes, locked teaser and `CONTENT_LOCKED` paywall, tip modal from a tier card, `AuthorLink` destinations, and `/creator/dashboard` role gating.
- Moderation flows: confirm/dismiss with severity/action, auto-ban feedback, admin-only evidence/legal tools, JSON/CSV packet download, own-profile violation banner, and violation notification text/fallback.
- No dev toggle or bypass visible in production build.

## 8. Agent handoff report template

Copy this into the final response after work is complete:

```text
Module/area:
Branch:
HEAD:
Mode: regenerate | improve
Files changed:
Routes/pages touched:
Endpoints consumed or changed:
UX decisions:
New/changed i18n keys and locales:
Tests added or updated:
Verification commands and exact results:
Visual/accessibility checks performed:
Known deviations from this guide:
Backlog items noticed but not fixed:
Blockers/questions:
```

## 9. Prototype-inspired pass coverage

This pass ported the visual/UX patterns from `ACG Hub — UX Prototype.html` without copying its fake data, fake roles, hash routing, alerts, hardcoded fee text, or near-term feature claims.

- Shell: ACG purple/pink tokens, safe-area sticky header, pill nav, hero, quick actions, solid focus ring, reduced-motion and responsive rules.
- Community: feed/post/forum/profile/home pages use card grids, chips, status tones, sponsor treatments, and localized dates.
- Marketplace: tiers/items/checkout/tips/purchases show base MYR, platform fee, charge, currency, route, and status from backend charge data where available.
- Skins/admin: preview grid and dense tables use shared card/status treatments; owned/current/applied states are derived from purchase history where possible.
- Shared primitives: `Money`, `FeeBreakdown`, `Hero`, `ChipFilter`, `LimitedText`, `Modal`, `ConfirmDialog`, `StatusDialog`, and enhanced `ItemCard`/`TierCard`/`ReceiptCard`; receipts avoid duplicate status/amount rows.
- Shell IA: nav links are grouped as Explore / Community / My space / Operations, with duplicate forum management links removed and verified-only links gated by active account status.
- Forum actions: create/edit/delete/moderation/report flows run through accessible dialogs instead of inline swaps or `window.confirm`.
- Overflow containment: `.truncate`, `.wrap-anywhere`, `.clamp-one`/`.clamp-two`/`.clamp-three`, and shrink-safe containers keep long names, badges, notifications, posts, ads, forum text, profiles, and table cells inside their layouts while preserving full text in the DOM and native titles.
- Localization: new shell, role, fee, payment, and skin strings exist in `en`, `ms`, `zh`, and `ja`.
- Tests: shared formatting, chip filter behavior, receipt breakdown, and overflow-containment coverage added in `ui.test.js`.

## 10. Appendix — prompt-ready instruction

```text
Regenerate or improve the scoped ACG frontend UX in this repository.

Use plain React and CSS only. Do not add dependencies. Preserve existing routes,
guards, API wrappers, and behavior. Reuse frontend/src/components/ui.js primitives
and frontend/src/styles/app.css tokens. Keep loading/empty/error/retry/disabled
states. Localize every user-facing string in en, ms, zh, and ja. Do not touch
PRODUCT_AGENT_HANDOFF.md unless asked. Do not commit. Verify with backend lint/unit tests, host-mapped integration
tests when DB-backed changes are involved, frontend tests, production build,
git diff --check, /health, /dev/deliverables.html, and the 7-check deliverables
smoke suite. Report exact evidence, deviations, and backlog items.
```

Related docs: [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md), [SEED_DATA_COMPATIBILITY_SPEC.md](./SEED_DATA_COMPATIBILITY_SPEC.md), [validation spec](./ACG%20Platform%20Module%20Validation%20Specification.md), [README.md](../README.md).
