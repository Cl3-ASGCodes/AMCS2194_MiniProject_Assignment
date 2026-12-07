# Full UI Redesign Plan — Tracking Export

Branch: current branch (`Cl3-branch`)
Generated: 2026-11-24
Baseline commit: `85ff3d4 complete phase f skin and currency ux`
Implemented through: `cb22d40 complete ui redesign phases 3 to 7`
Status: implemented; manual UAT remains pending
Scope of this document: phased UI redesign plan informed by X, Patreon, HoYoLAB, and Webtoon.

## 1. Target Experience

Redesign the whole app as an editorial ACG network, blending:

- **X**: information density, sticky timeline, inline composer, left rail, trends.
- **Patreon**: creator identity, membership CTA, tier hierarchy, supporter-only content.
- **HoYoLAB**: category-driven community discovery, badges, rich threads, nested replies.
- **Webtoon**: image-first posters, genre rails, bold covers, discovery shelves.

## 2. Guardrails

- Preserve every route, role gate, API contract, error format, and Phase F currency behavior.
- No new dependencies. Use inline SVG icons.
- Keep 4-locale parity (`en`, `ms`, `zh`, `ja`), 375px support, keyboard access, reduced motion.
- Migrate page-by-page; keep legacy CSS class aliases until tests are migrated.
- Isolate unrelated work in its own commit before starting UI redesign work.

## 3. Design System

Refactor `frontend/src/styles/app.css:1` into an import barrel with:

- `tokens.css`: neutral canvas/surface/ink palette, context accents, spacing 4/8/12/16/24/32/48, radius scale, z-index scale.
- `base.css`: typography, focus rings, form controls, image resets, safe areas.
- `layout.css`: shell rails, page grids, sticky regions.
- `components.css`: buttons, cards, tabs, badges, dialogs, media frames.
- `features/*.css`: feed, creator, marketplace, forum, studio, admin.

Visual rules:

- Border-first surfaces; reduce generic card-in-card shadows.
- One brand accent, plus restrained creator/community/discovery accents.
- Strong display headings, tabular numerals for money.
- Image-led layouts with `MediaFrame` aspect ratios: hero 16:9, item poster 3:4, feed 4:3, avatar 1:1.
- Fix current undefined tokens such as `--txt` and `--radius-sm` in `app.css`.

## 4. App Shell And Navigation

Replace the sticky top nav in `frontend/src/components/Layout.js:40` and grouped links in `frontend/src/config/navigation.js:3`.

### 4.1 Desktop

- Fixed 240px left rail: Home, Feed, Explore, Forum, More.
- Primary Create button; notification bell and user card at the bottom.
- Contextual search/page bar above content.
- Optional right rail on feed, forum, and discovery pages.

### 4.2 Tablet

- 72px icon rail with tooltips.

### 4.3 Mobile

- Slim top bar with page title, search, notifications.
- Bottom tabs: Home, Feed, Explore, Forum, You.
- Explore opens a sheet for Tiers, Items, Ads; secondary/account links live under You.
- Create becomes a floating action button or feed header action.

Keep `EXACT_NAV_PATHS`, active-state logic, permission filtering, banners, skip link, and focus return behavior.

## 5. Page Direction

| Surface | Reference | Redesign |
|---|---|---|
| Home | Webtoon | Image-led hero, new releases, trending creators, community spotlight, membership spotlight. Move module-status table to a low-priority “Build status” section. |
| Feed | X | Sticky timeline header, collapsed composer, dense post cards, media, engagement row, native ads, trends/suggested rail. |
| Post detail | X | Conversation layout with main post, reply composer, threaded comments, clearer locked-post teaser. |
| Creator profile | Patreon | Cover image, avatar, bio, follower stats, prominent Join/Tip actions, featured tier, sticky membership rail. |
| Tiers | Patreon | Editorial tier cards, benefit checklist, “Most popular”, access state, currency selector, cleaner join dialog. |
| Items | Webtoon | Poster-style item cards using `item.mediaUrl`, type chips, creator identity, price, quick view/buy. |
| Checkout | Patreon | Image-led order summary, sticky payment card, trust copy, price/fee breakdown, clear confirmation. |
| Forum hub | HoYoLAB | Community hero, category tiles, recent/pinned threads, hot/new/top filters, Create Thread CTA. |
| Thread list | HoYoLAB | Category rail plus thread feed, color-coded categories, author/time metadata, pinned/locked badges. |
| Thread detail | HoYoLAB | Article header, rich body, nested reply cards, sticky reply composer, management actions in overflow. |
| Creator Studio | Patreon Studio | Studio subnav, KPI cards, earnings chart, supporters/activity panels, quick-create actions, live tier/item previews. |
| Account/wallet | Webtoon/Patreon | Profile/settings center, subscriptions/purchases history, skins preview studio, tips support flow. |
| Auth | Editorial | Split image panel on desktop, focused card on mobile, clear validation and verification states. |
| Admin/moderation | Ops console | Dense filters, split queue/detail layout, responsive table-to-card fallback, preserved destructive confirmations. |
| Ads/notifications/errors | Native | Promoted cards with imagery, mobile notification sheet, branded empty/error/not-found states. |

## 6. Implementation Phases

### Phase 0 — Foundation

- [x] Token/CSS architecture.
- [x] Inline icon set.
- [x] `MediaFrame` component.
- [x] Typography and motion updates.
- [x] Shared primitives.
- [x] Audit RTL-unaffected layout, image loading, existing test selectors.
- Audit: layout remains LTR-only; lazy loading exists on post media but not avatars; existing tests rely on stable class selectors that are preserved.
- Exit: no visual regressions outside intended primitives; tests still pass.

### Phase 1 — Shell

- [x] Implement desktop rail.
- [x] Implement tablet rail.
- [x] Implement mobile bottom nav.
- [x] Implement command/search sheet.
- [x] Implement user menu and notification sheet.
- [x] Preserve role-based groups and active-route behavior.
- Exit: every route reachable by role; 375px navigation works.

### Phase 2 — Shared Components

- [x] Split `frontend/src/components/ui.js` into primitives behind a re-export barrel.
- [x] Restyle `Hero`, `PageHeader`, `Shelf`, `PostCard`, `ItemCard`, `TierCard`, dialogs, states, tables.
- [x] Preserve accessible names and existing props.
- Exit: baseline 53 suites/246 tests pass.

### Phase 3 — Discovery And Social

- [x] Home.
- [x] Feed.
- [x] Post list/detail.
- [x] Ads.
- [x] Notifications.
- [x] Add image-led shelves using existing endpoints with capped, independently-failing sections.
- Exit: feed density, composer, locked content, and engagement flows validated.

### Phase 4 — Creator And Commerce

- [x] Public profile.
- [x] Tiers.
- [x] Items.
- [x] Checkout.
- [x] Tips.
- [x] Skins.
- [x] Subscriptions.
- [x] Purchases.
- [x] Creator management.
- [x] Preserve shared currency context and quote caching.
- Exit: subscribe, buy, tip, currency, and receipt flows unchanged.

### Phase 5 — Community

- [x] Forum hub.
- [x] Category management.
- [x] Thread list.
- [x] Thread detail.
- [x] Replies.
- [x] Reports.
- [x] Split public browsing from management tools via role-gated panels.
- Exit: create/edit/delete/reply/moderation flows unchanged.

### Phase 6 — Account And Operations

- [x] Auth.
- [x] Profile/settings.
- [x] Admin dashboard/ads/users.
- [x] Moderation.
- [x] Error/unauthorized pages.
- Exit: all admin and moderation workflows remain keyboard-operable.

### Phase 7 — Hardening

- [x] i18n additions in all four locales.
- [x] 375/768/1024/1440 checks.
- [x] Light/dark checks.
- [x] Image failure states.
- [x] Reduced motion.
- [x] Run frontend tests/build; backend checks only if API changes are approved.
- [ ] Manual UAT for signed-out, user, creator, admin, moderator.

## 7. Imagery And Data Dependencies

- Use existing real assets first: `avatarUrl`, post `mediaUrl`, item `mediaUrl`, ad `mediaUrl`.
- Creator cover image does not exist in the user schema; v1 can derive it from the latest post/item image.
- Item cards currently ignore `item.mediaUrl`; redesign should render it.
- Optional backend work if full creator banners or item uploads are required: add a user cover field and item presigned upload flow.
- Home shelves can use existing tier/item/post/forum list endpoints; cap visible items and avoid extra quote requests.
- Global search currently only supports posts/forum; creators/items search needs backend work and should remain out of the UI-only phase.
- Preserve Phase F quote behavior and cache; do not add currency conversions to new decorative cards or rails.

## 8. Verification

- Existing frontend baseline: **53 suites / 246 tests**; after Phase 7: **55 suites / 262 tests**.
- Current UX build worktree (shared form partials, quick tour, unified profile with staged skin overlay, country select, Debug nav, dashboard scroll regions, marketplace search refinement): **56 suites / 295 tests**.
- Add coverage for shell navigation, mobile tabs, focus return, media fallback, and key page states.
- Check keyboard traversal, focus traps, active nav, alt text, contrast, reduced motion, and 44px touch targets.
- Check all four locales with long labels at 375px.
- Check image/no-image/broken-image, loading/empty/error/retry, signed-out/role states.
- Frontend lint remains unavailable until an ESLint config exists; use build, tests, and manual review.

## 9. Decisions To Confirm Before Implementation

- [ ] Creator covers: derive from latest post/item for v1, or add a backend cover-image field?
- [ ] Item imagery: external image URL only, or add presigned item image uploads?
- [ ] Global search: keep post/forum search initially, or add backend creator/item search?
- [ ] Module readiness table: preserve it in a low-priority Build Status section, or move it to admin-only?
