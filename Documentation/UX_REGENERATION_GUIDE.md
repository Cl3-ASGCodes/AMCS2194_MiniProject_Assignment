# ACG Platform — UX Regeneration Guide

Hands-off instructions for LLM/agents and maintainers regenerating or improving the current React UX. This document records the delivered pattern, the regeneration workflow, known weak spots, and the verification needed before reporting completion.

## Document control

| Field | Value |
|---|---|
| Version | 1.0 |
| Last verified | 2026-11-21 |
| Branch in workspace | `Cl3-branch` |
| HEAD at verification | `062964d` |
| Worktree at verification | Dirty: prior module work, SQL seed changes, and uncommitted UX refactor |
| Artifact status | New standalone guide; no commit made |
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

The approved UX scope is **partial + high-traffic pages**. The reader HUD pattern is intentionally skipped because this build has no reader route/backend.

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

All shared presentational primitives live in [ui.js](../frontend/src/components/ui.js).

| Primitive | Lines | Contract |
|---|---:|---|
| `PageHeader` | 4–15 | `eyebrow`, `title`, `description`, `actions`; renders `.page-header`. |
| `Shelf` | 17–30 | Section wrapper with `.shelf-head`; use for grouped page content. |
| `Tabs` | 32–49 | Controlled `value`/`onChange`; ARIA tablist and active tab styling. |
| `InlineAlert` | 51–54 | `info`, `success`, `warning`, `error`; error uses `role="alert"`. |
| `StatusBadge` | 56–59 | `neutral`, `info`, `success`, `warning`, `error`. |
| `Avatar` | 61–66 | Image or initial placeholder; `small`/`large` size modifiers. |
| `PostCard` | 68–91 | Post author/content/media/detail link plus `actions` and `children` slots. |
| `ItemCard` | 93–112 | Card art by `item.itemType`, creator/price metadata, optional buy link. |
| `TierCard` | 114–160 | Tier display plus optional currency/subscribe controls; heavy prop contract. |
| `ReceiptCard` | 162–179 | First row becomes header status badge; remaining rows render in a definition grid. |
| `StatePage` | 181–192 | Full-page empty/error/unauthorized/404 state with optional CTA. |

Supporting primitives:

- [Field.js](../frontend/src/components/Field.js): polymorphic `as` prop, generated id, `aria-describedby`, `aria-invalid`, field errors.
- [PageState.js](../frontend/src/components/PageState.js): priority `loading → error → empty → children`, spinner, `InlineAlert`, retry button.
- [ConfirmButton.js](../frontend/src/components/ConfirmButton.js): destructive action confirmation for legacy/non-forum flows.
- [Modal.js](../frontend/src/components/Modal.js) and `ConfirmDialog`/`StatusDialog` in [ui.js](../frontend/src/components/ui.js): reusable accessible dialogs with focus trap, Escape/backdrop close, focus restore, and body scroll lock.
- [Pagination.js](../frontend/src/components/Pagination.js): shared pagination controls.
- [ProtectedRoute.js](../frontend/src/components/ProtectedRoute.js) and [RoleRoute.js](../frontend/src/components/RoleRoute.js): route guards.

### 2.2 App shell

[Layout.js](../frontend/src/components/Layout.js) owns the shell:

- Skip link at line 73.
- Four role-filtered nav groups defined in [navigation.js](../frontend/src/config/navigation.js): Explore, Community, My space, Operations. `/` and `/forum` use exact active matching; verified-only links stay hidden until `accountStatus === 'active'`.
- `<details>` mobile menu at lines 86–102.
- `DevRoleSwitcher` one-click role-login panel, `LanguageSwitcher`, `NotificationBell` at lines 103–117.
- `VerifyBanner` and `TutorialBanner` at lines 119–120.
- `<main className="page" id="main-content">` at line 121.

[TutorialBanner.js](../frontend/src/components/TutorialBanner.js) is a three-step onboarding card shown to logged-in users with `tutorialDismissed !== true`; skip calls `PATCH /users/me/settings`.

[App.js](../frontend/src/App.js) keeps every route under `Layout`, uses `RoleRoute requireVerified` for checkout/tips/skins/moderation, uses `MODERATION_ROLES` for `/moderation`, checks `user.roles[]` for creator/admin pages, and `NotFoundPage` for the catch-all.

### 2.3 Page map

| Route / area | File | UX target |
|---|---|---|
| `/` | [HomePage.js](../frontend/src/features/home/HomePage.js) | Role-aware dashboard: hero, quick actions, delivered/planned module catalogue. |
| `/feed` | [FeedPage.js](../frontend/src/features/feed/FeedPage.js) | X/HoYoLAB-style feed with tabs, `PostCard` posts, distinct sponsored cards. |
| `/posts` | [PostListPage.js](../frontend/src/features/feed/PostListPage.js) | Composer plus paginated `PostCard` list with inline edit/delete. |
| `/posts/:id` | [PostDetailPage.js](../frontend/src/features/feed/PostDetailPage.js) | Bounded detail layout: post card plus author aside and owner actions. |
| `/u/:username` | [PublicProfilePage.js](../frontend/src/features/profile/PublicProfilePage.js) | Creator hero, stats, posts/tiers/items tabs. |
| `/tiers` | [TierBrowsePage.js](../frontend/src/features/marketplace/TierBrowsePage.js) | Membership cards with access badge, currency select, subscribe action. |
| `/items` | [ItemBrowsePage.js](../frontend/src/features/marketplace/ItemBrowsePage.js) | Marketplace shelves/cards with type/creator filters. |
| `/forum`, `/forum/threads`, `/forum/threads/:id` | [ForumCategoriesPage.js](../frontend/src/features/forum/ForumCategoriesPage.js), [ForumThreadsPage.js](../frontend/src/features/forum/ForumThreadsPage.js), [ForumThreadPage.js](../frontend/src/features/forum/ForumThreadPage.js) | Create/update forums and threads, manage scoped moderators, and run leave/delete/moderation/report actions through accessible dialogs with owner-exit warnings. |
| `/moderation` | [ModerationPage.js](../frontend/src/features/moderation/ModerationPage.js) | Report queue plus post hide/remove/pin/lock controls; scoped to moderator roles. |
| `/admin/users` | [AdminUsersPage.js](../frontend/src/features/admin/AdminUsersPage.js) | Account status plus global/scoped role grants; eligibility floors and destructive confirmations. |
| `/admin/dashboard` | [AdminDashboardPage.js](../frontend/src/features/admin/AdminDashboardPage.js) | Admin-only ad/report/request KPI cards, ad performance table, report signal groups, request error log, date-range chips, and per-section retry/refresh. |
| `/checkout/:id` | [CheckoutPage.js](../frontend/src/features/marketplace/CheckoutPage.js) | Order summary + payment form + receipt card. |
| `/tips` | [TipPage.js](../frontend/src/features/marketplace/TipPage.js) | Support card, preset amounts, tip form, receipt card. |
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
- Domain patterns at lines 87–174: profile, tabs, notifications, states, feed, item, tier, receipt, checkout.
- Responsive breakpoints: 900px collapses nav/two-column layouts; 768px and 360px tighten spacing and grids.

Rules:

- Prefer existing classes and tokens before adding CSS.
- New reusable class names belong in `app.css`, not inline styles.
- Keep dark-mode contrast and focus visibility.
- Do not add Tailwind/React Query/React Hook Form/Tiptap usage; `package.json` lists some unused packages, but the delivered pattern is plain React + CSS.

### 2.5 i18n contract

[i18n/index.js](../frontend/src/i18n/index.js) defines base namespaces for `en`, `ms`, `zh`, `ja`, shallow-merges module resources at lines 97–99, syncs `document.documentElement.lang` at lines 102–114, and exports `LANGUAGES`.

[i18n/modules.js](../frontend/src/i18n/modules.js) contains full copies of `common`, `links`, `modules`, `moduleHome`, `ux`, `unauthorized`, and all domain namespaces.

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
- API calls go through [api/modules.js](../frontend/src/api/modules.js); keep envelope unwrapping and `X-Dev-Bypass` behavior intact.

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

Items marked fixed were covered by the prototype-inspired UX pass; remaining items are still backlog.

1. Fixed: mobile nav Home link now uses `end={to === '/'}` in [Layout.js](../frontend/src/components/Layout.js).
2. Fixed: `ItemCard` emits item type art classes/styles through [app.css](../frontend/src/styles/app.css).
3. Mitigated: checkout supports query snapshot fallback; a direct by-id lookup is still absent.
4. Partially addressed: `TierCard` supports `hideCurrency`; display-only pages still pass no-op callbacks.
5. Partially addressed: shared primitives now have [ui.test.js](../frontend/src/components/ui.test.js); [Layout.test.js](../frontend/src/components/Layout.test.js), [Modal.test.js](../frontend/src/components/Modal.test.js), [ReportForm.test.js](../frontend/src/features/moderation/ReportForm.test.js), and the three forum page tests cover the new shell/dialog flows.
6. Open: i18n has four full copies and shallow merge; there is no automated key-parity check.
7. Open: Legacy pages still use raw `.err`/`.ok` text and older classes such as `.avatar.ph`; [ProfilePage.js:40](../frontend/src/features/profile/ProfilePage.js#L40) is one example.
8. Open: `package.json` lists unused Tailwind/React Query/etc.; docs say the delivered pattern does not use them.
9. Open: `PostDetailPage` does not reset `busy` on the successful delete path because it navigates immediately.

## 7. Verification

From `frontend/`:

```bash
CI=true npm test -- --watchAll=false
npm run build
```

From repo root:

```bash
git diff --check
git status --short
curl -fsS http://127.0.0.1:5000/health
curl -fsS -o /dev/null -w 'deliverables_http=%{http_code}\n' http://127.0.0.1:5000/dev/deliverables.html
```

For the deliverables smoke suite, open `http://127.0.0.1:5000/dev/deliverables.html`, click **Run deliverables checks**, and copy the evidence block. An ad-hoc jsdom runner was used previously but is not committed automation.

Last known baseline results:

| Check | Expected baseline |
|---|---|
| Frontend tests | `21 suites, 61 tests passed` |
| Production build | `Compiled successfully` |
| Deliverables smoke | `7 passed, 0 failed, 0 skipped` |
| `git diff --check` | No output |
| `/health` | `{"ok":true,...}` |
| `/dev/deliverables.html` | `deliverables_http=200` |

If tests are added, exact counts may change; the requirement is zero failures, no unexplained skips, and a successful build.

Manual UX checks:

- 1440px, 768px, 360px widths.
- Light and dark color schemes.
- Keyboard-only traversal: skip link, nav, tabs, fields, buttons.
- Visible focus ring on every interactive element.
- Loading, empty, error, retry, disabled, and success states.
- Role switcher: anonymous, user, creator, moderator, admin; verify JWT stays `user`/`admin` while `user.roles[]` drives UI.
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
PRODUCT_AGENT_HANDOFF.md unless asked. Do not commit. Verify with frontend tests,
production build, git diff --check, /health, /dev/deliverables.html, and the 7-check
deliverables smoke suite. Report exact evidence, deviations, and backlog items.
```

Related docs: [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md), [SEED_DATA_COMPATIBILITY_SPEC.md](./SEED_DATA_COMPATIBILITY_SPEC.md), [validation spec](./ACG%20Platform%20Module%20Validation%20Specification.md), [README.md](../README.md).
