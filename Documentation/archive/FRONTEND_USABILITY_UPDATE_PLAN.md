# Frontend Usability Update Plan — Phase C Export

> **Archived / superseded:** historical Phase C plan only. The full redesign is tracked in [UI_REDESIGN_PLAN.md](../ui-redesign/UI_REDESIGN_PLAN.md).

Branch: `Cl3-branch` at the time
Generated: 2026-11-23
Status: Phase A+B implemented and verified; Phase C planned and approved
Scope of this document: reference-app parity plan plus concrete Phase C implementation plan for M4 Subscriptions and Marketplace.

## 1. Source plan

### 1.1 Objective

Copy interaction patterns from reference apps into the existing ACG Platform frontend, without adding dependencies or fake backend behavior. The modules in scope are M4 Subscriptions/Marketplace, M5 Feed, M6 Forum, M8 Admin, profile skins, and payment routing. Auth, Content, and Artwork dependencies use mock endpoints only where the real endpoint is unavailable.

### 1.2 Reference behavior

| Module | Reference | Usability patterns |
|---|---|---|
| M5 Feed | X/Twitter | Composer at top, character counter, inline media preview, optimistic like/re-share, For you/Following tabs, hashtag links, infinite scroll, translate button |
| M4 Subscriptions | Patreon / Fanbox | Creator tier cards side by side, Join CTA, locked teaser with blur and Unlock with Tier X, tip modal with presets, member-only badge |
| M6 Forum | HoYoLAB | Category sidebar, thread list with Hot/New/Top, pinned and official badges, nested replies, rich composer with category and tag picker |
| M8 Admin | Admin consoles | Sidebar nav, data tables with search/filter/sort/pagination, status pills, confirm dialogs, ad create/edit with preview |
| Extras | Pixiv / Patreon | Skin picker with live preview, checkout with currency selector |
| Cross-cutting | All | Responsive layout, skeleton loaders, toasts, empty states, language switcher, age-gate modal |

### 1.3 Phased roadmap

- Phase A: shared UI foundation.
- Phase B: M5 social feed.
- Phase C: M4 subscriptions and marketplace.
- Phase D: M6 forum.
- Phase E: M8 admin.
- Phase F: extras.

### 1.4 Per-feature acceptance

- Matches the reference interaction.
- Has loading, empty, and error states.
- Works at 375px and desktop widths.
- Destructive actions use a confirm dialog; success/failure shows a toast.
- Form validation appears inline.
- Each CRUD function is reachable from the UI and demonstrable in under a minute.

## 2. Current implementation status

### 2.1 Phase A — complete

Implemented:

- Toast provider and hook.
- Skeleton and skeleton-aware `PageState`.
- `InfiniteList`.
- Shared `EmptyState`.
- Top-bar global search.
- Full-width responsive shell and feed layout CSS.
- Shared i18n keys for new UI in `en`, `ms`, `zh`, `ja`.
- Focused tests for new shared components.

### 2.2 Phase B — complete

Implemented:

- Backend following feed filter and verified 401 when unauthenticated.
- Backend post search, media key ownership, media URL serialization, and real translation endpoint.
- Feed composer, tabs, infinite scroll, trending hashtag rail, inline edit/delete.
- Post list search via `?q=`, shared composer, infinite scroll, post actions.
- Post detail hashtag rendering, translation, post menu, and toasts.
- Optimistic like/share with rollback.
- Focused backend and frontend tests.

Verification at export time:

- Frontend: 51 suites / 214 tests pass; production build passes.
- Backend: 8 suites / 52 tests pass; 16 DB suites skipped without `ACG_TEST_DB=dev`.
- Backend lint: 0 errors, 1 pre-existing warning at `backend/src/services/notify.js:6`.
- `git diff --check`: clean.

### 2.3 Phase A+B decisions that affect later phases

- Work remains on `Cl3-branch`; do not switch to `dev`.
- Keep top navigation; no left sidebar or mobile bottom tab bar.
- Use full viewport layout.
- No new dependencies.
- No code comments.
- i18n parity for `en`, `ms`, `zh`, `ja`.
- Do not commit/push implementation work unless explicitly requested.
- Preserve API contract: `/api/v1`, camelCase, `{ data, meta? }`, and structured errors.
- `unwrap()` returns `response.data`; detail/edit callers use `result?.data || result`.

## 3. Phase C — M4 Subscriptions and Marketplace

### 3.1 Approved decisions

- Branch: stay on `Cl3-branch`; do not disturb the uncommitted A+B work.
- Shell: keep current top navigation.
- Backend scope: include `GET /items/:id` and creator summaries on tier/item list responses.
- Confirmation dialogs are part of subscribe and payment flows.
- No new dependencies.

### 3.2 Current gap analysis

| Phase C item | Current status | Main gap |
|---|---|---|
| Creator tier manager with live preview | Partial | CRUD and table exist; no live `TierCard` preview; delete uses `window.confirm` |
| Public tier-card view with subscribe flow | Partial | Subscribe charges immediately; no confirmation step; PublicProfile has no receipt; tier currency rendering is inconsistent |
| Tip modal with presets and custom amounts | Done | Minor polish only: redundant creator ID field in modal and bare preset labels |
| Reusable locked-content component | Partial | `LockedPostCard` is post-specific; no generic wrapper or lock icon |
| Marketplace item list and purchase flow | Done with gaps | No `GET /items/:id`; checkout depends on `items.list({ limit: 100 })` plus URL snapshot; creator names and route preview are weak |

### 3.3 Implementation steps

#### Step 0 — Preflight

- Confirm branch is `Cl3-branch`.
- Leave existing A+B work uncommitted unless separately requested.
- Run baseline frontend/backend verification before editing shared M4 files.

#### Step 1 — Shared M4 primitives

Files:

- `frontend/src/components/ui.js`
- `frontend/src/styles/app.css`
- `frontend/src/components/ui.test.js`

Changes:

- Extend `TierCard` with a read-only/preview mode for the creator tier form.
- Fix `TierCard` to use `tier.currency` for the base price instead of hardcoded MYR.
- Add a generic `LockedContent` primitive with blurred teaser, lock glyph, title/excerpt, badge, CTA slot, and children slot.
- Refactor `LockedPostCard` to compose `LockedContent` while preserving existing post behavior.
- Add CSS for tier preview, lock icon, confirmation dialog spacing, and fee route display.
- Add tests for `TierCard` preview/currency and `LockedContent`.

#### Step 2 — Creator tier manager

Files:

- `frontend/src/features/marketplace/CreatorTierManagePage.js`
- `frontend/src/features/marketplace/CreatorTierManagePage.test.js`
- `frontend/src/i18n/modules.js`

Changes:

- Add a live `TierCard` preview driven by current form state.
- Keep the existing management table.
- Replace `ConfirmButton` delete with accessible `ConfirmDialog`.
- Add toast feedback for create/update/delete while retaining inline validation.
- Add i18n strings in all four locales for preview labels and confirmations.
- Tests: preview updates, edit prefill/save, delete confirm, 409 active-subscriber conflict.

#### Step 3 — Tier browse and subscribe flow

Files:

- `frontend/src/features/marketplace/TierBrowsePage.js`
- `frontend/src/features/profile/PublicProfilePage.js`
- `frontend/src/features/marketplace/SubscribeDialog.js` (new)
- `frontend/src/features/marketplace/TierBrowsePage.test.js`
- `frontend/src/features/profile/PublicProfilePage.test.js`

Changes:

- Add shared `SubscribeDialog`.
- Show tier, base price/currency, billing cycle, selected currency, and fee note before charging.
- Call `subscriptions.create` only after confirm; cancel must not call the API.
- Add receipt handling to `PublicProfilePage`; keep existing receipt in `TierBrowsePage`.
- Preserve anonymous, self-subscribe, duplicate, failed-payment, and access-refresh behavior.
- Add toast success/failure feedback.
- Tests: confirm-before-call, cancel, success receipt, payment failure, self-subscribe, PublicProfile receipt.

#### Step 4 — Tip modal polish

Files:

- `frontend/src/features/marketplace/TipForm.js`
- `frontend/src/features/marketplace/TipModal.js`
- `frontend/src/features/marketplace/TipPage.test.js`
- New `TipForm.test.js` or `TipModal.test.js`

Changes:

- Hide or lock the Creator ID field when `creatorId` comes from the modal.
- Show preset amounts with the active currency context.
- Add tests for presets, custom amount, self-tip, payment failure, and success receipt.
- No backend change required.

#### Step 5 — Locked content reuse

Files:

- `frontend/src/components/ui.js` or new `frontend/src/components/LockedContent.js`
- `frontend/src/features/profile/PublicProfilePage.js`
- `frontend/src/components/ui.test.js`

Changes:

- Use the generic locked-content primitive through `LockedPostCard`.
- Keep backend-owned teaser shape.
- Do not render locked content.
- Add lock glyph with `aria-hidden` and visible text status.
- Tests: generic locked content, post composition, CTA behavior, no content leakage.

#### Step 6 — Marketplace item detail and checkout

Backend files:

- `backend/src/modules/items/items.routes.js`
- `backend/src/modules/items/items.schema.js`
- `backend/src/modules/items/items.service.js`
- `backend/tests/modules/m4.test.js`

Backend changes:

- Add public `GET /api/v1/items/:id`.
- Reuse `items.service.find`.
- Validate positive integer id.
- Register OpenAPI metadata.
- Return `{ data: item }`.
- Add tests for success and 404.

Creator summaries:

- Enrich tier and item list responses with a serialized `creator` summary using `backend/src/modules/users/users.serializer.js`.
- Avoid N+1 lookups; use batch author loading.
- Update relevant M4 backend tests.

Frontend files:

- `frontend/src/api/modules.js`
- `frontend/src/features/marketplace/CheckoutPage.js`
- `frontend/src/features/marketplace/ItemBrowsePage.js`
- `frontend/src/features/marketplace/CheckoutPage.test.js`
- `frontend/src/features/marketplace/ItemBrowsePage.test.js`
- `frontend/src/api/modules.test.js`

Frontend changes:

- Add `items.get(id)`.
- Checkout loader prefers `items.get(id)`.
- Retain URL snapshot fallback only for compatibility with old links.
- Show creator name when available.
- Show `preview.route` in the pre-payment quote section.
- Add payment confirmation showing item, amount, fee, currency, and route.
- Tests: detail lookup, snapshot fallback, creator display, route preview, API wrapper.

### 3.4 Test strategy

- Expand `CreatorTierManagePage.test.js` for edit/delete/preview/conflict.
- Expand `TierBrowsePage.test.js` and `PublicProfilePage.test.js` for confirmation and receipts.
- Add tip form/modal focused tests.
- Expand `ui.test.js` for `TierCard`, `LockedContent`, and currency behavior.
- Expand `api/modules.test.js` for `items.get`, subscription mock headers, tip mock headers, and quote.
- Extend `backend/tests/modules/m4.test.js` for item detail and creator summaries.
- Keep `backend/tests/modules/access-gating.test.js` as locked-content backend coverage.

### 3.5 Verification commands

Backend:

```bash
npm test -- --runInBand
npm run lint
```

Frontend:

```bash
CI=true npm test -- --watchAll=false
npm run build
```

Repository root:

```bash
git diff --check
git status --short
```

Manual checks:

- 375px and desktop widths.
- Light/dark themes.
- Keyboard-only dialog traversal.
- Subscribe confirm/cancel.
- Successful and failed payment receipts.
- Locked teaser behavior.
- Item deep link checkout.
- Tier CRUD with active-subscriber conflict.

### 3.6 Risks

- A+B changes are uncommitted on `Cl3-branch`; Phase C must not stage them accidentally.
- M4 changes touch shared files such as `ui.js`, `api/modules.js`, and `i18n/modules.js`.
- Tier currency handling must not show a converted amount before backend quote/charge confirms it.
- The `.13` mock-payment failure rule and dev-only toggles must remain non-production behavior.
- No automated i18n key parity exists; all new keys must be checked manually across four locales.

## 4. Later phases

- Phase D: M6 Forum — category sidebar, Hot/New/Top sort, thread detail, new-thread form, edit/delete/report, optional nested replies.
- Phase E: M8 Admin — route guard, ads table with filters and preview, user status table, dashboard summary cards.
- Phase F: Extras — skin picker preview/apply and currency selector/localized prices.
