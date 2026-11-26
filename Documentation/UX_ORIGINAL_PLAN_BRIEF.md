# ACG Platform — UX Brief Aligned to the Original Assignment Plan

Companion to [UX_REGENERATION_GUIDE.md](./UX_REGENERATION_GUIDE.md) and [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md).
Those two say **how** the current UI is built and **what** the backend does. This file says **why** the UX should look and behave the way it does, traced back to the original assignment plan (problem statement, objectives, scope, requirements, NFRs), so an agent can regenerate or improve screens that fit the plan rather than just "look nice".

## 0. How to use this file

Precedence (highest first):

1. Source code (`frontend/src/**`, `backend/src/**`) and runtime evidence (`/health`, `/api/v1/docs.json`).
2. `PRODUCT_AGENT_HANDOFF.md` (as-built behavior, endpoints, roles).
3. `UX_REGENERATION_GUIDE.md` (primitives, workflow, rules, verification).
4. **This file** (intent, personas, plan traceability, UX acceptance criteria).
5. Original assignment document (problem/objectives/scope) — intent only.

Rules inherited from the guide (do not relax): plain React + CSS only, no new dependencies, preserve routes/guards/API wrappers, reuse `ui.js` primitives and `app.css` tokens, keep loading/empty/error/retry/disabled states, localize every string in `en`, `ms`, `zh`, `ja`, no dev toggles in production, do not commit unless asked.

**Git:** work continues on the current branch (`Cl3-branch`). Older `dev` branch instructions in this brief are historical intent only; confirm the current branch before editing and report any mismatch.

If this file conflicts with the code, follow the code and report the conflict.

## 1. The original plan, distilled for UX

### 1.1 Problem the UI must visibly solve

| Plan problem | What the user should feel in the UI |
|---|---|
| Platform fragmentation (Pixiv + X + Patreon + Webtoon/AO3 + HoYoLAB) | One hub: one login, one shell, one navigation. Art, posts, forum, memberships and marketplace are reachable in ≤2 clicks from Home. |
| No safe space / cyberbullying / copyright misuse | Safety is always visible: report entry points on user content, clear community tone, transparent moderation states, no surprise bans. |
| Friction for doujinshi/novel creators | Creator tools feel first-class: tiers, items, tips, receipts, fee transparency in one creator area. |
| Cross-cultural / geographic borders | Language switcher always reachable, multi-currency display, localized copy in 4 languages, no English-only dead ends. |

### 1.2 Objectives translated to UX goals

- **Objective 1 (unified, safe expression, community growth)** → cohesive shell, role-aware navigation, community-first Home, safety cues, inclusive localized copy.
- **Objective 2 (usable, accessible tools for creation and content access)** → low-friction creator forms, readable cards, accessible controls, responsive layouts, skippable onboarding.

### 1.3 Personas (from "Who is experiencing the problem")

| Persona | Role in app | Top jobs | UX priorities |
|---|---|---|---|
| **Creator** (illustrator, manga/doujinshi artist, novelist, indie dev) | `creator` | Publish, price tiers/items, see who supports them, get paid fairly | Fast creation forms, fee clarity (6% platform cut vs 8–12.9% market), receipts, public profile that sells |
| **Fan / reader** (multi-ethnic, global) | `user` | Discover, follow, subscribe, tip, discuss | Discovery shelves, clear price/currency, easy subscribe/tip, language comfort |
| **Moderator / admin** | `moderator`, `admin` | Keep community safe, manage ads and accounts | Dense-but-clear admin tables, status badges, confirm on destructive actions |
| **Stakeholder / investor** (evaluator) | any | See a coherent, legal-compliant, scalable product | Polished Home catalogue showing delivered vs planned modules honestly |

### 1.4 UX principles (derived; use these to break ties)

1. **One hub, not five apps.** Shared shell, shared card language, consistent actions.
2. **Safety is visible.** Users should always know how to report, what is moderated, and what is paid or sponsored.
3. **Money is transparent.** Show price, currency, fee, and result of every payment in plain language and a receipt.
4. **Every language is a first-class language.** No hardcoded strings; layouts survive longer Malay/Japanese/Chinese strings.
5. **Creators first on supply side, fans first on discovery side.** Creator pages sell; browse pages invite.
6. **Honest about scope.** Never fake a feature that has no backend (see section 4).
7. **Quiet by default.** Onboarding is skippable, dev tools hidden in production, ads clearly labelled.

## 2. Plan-to-UX traceability

### 2.1 Modules (original scope) → current UX status

Status comes from the handoff; "UX action" says what an agent should do.

| Plan module | Backend status (handoff) | UI status | UX action |
|---|---|---|---|
| M1 User Profile & Localization | Delivered primitives (auth, profile, settings, avatar, delete, language/country/birth date) | `/login`, `/register`, `/profile`, `/settings`, `/u/:username` | Polish; migrate legacy `.err/.ok` and `.avatar.ph` to shared primitives (backlog 7). Keep age-gate and language preferences discoverable. |
| M2 Comic & Novel Reader Hub | Schema only, no mounted API | No route | **Do not build a reader.** Show as "Planned" on Home. Reader HUD pattern stays skipped (guide section 0). |
| M3 Artwork Portfolio & Showcase | Schema only; `FeedPost.artworkId` optional | No gallery route | Do not invent a gallery. Post cards may show media. Mark "Planned". |
| M4 Subscription & Marketplace | Delivered (tiers, subscriptions, items, purchases, tips) | `/tiers`, `/items`, `/checkout/:id`, `/tips`, `/subscriptions/me`, `/purchases/me`, `/creator/tiers`, `/creator/items` | Core UX target. Fee transparency, receipts, access badges. |
| M5 Social Microblogging & Feed | Delivered (posts CRUD, feed, relevance sort) | `/feed`, `/posts`, `/posts/:id` | Core UX target. Comments/re-shares/hashtags/trending are **not** delivered; do not fake. Translation is backend-capable (DeepL, 503 if unconfigured) but has no mounted post-translate route in the handoff; report before adding a button. |
| M6 Game & Anime Forum | Delivered (categories list/create, thread CRUD, search) | `/forum`, `/forum/threads`, `/forum/threads/:id` | Core UX target. Wiki/official updates/replies are not delivered. |
| M7 Reporting System | Schema only, no mounted API | No route | **Gap vs the plan's safety promise.** Do not add a fake Report button. Either stop and report, or add a clearly disabled "Reporting coming soon" affordance only if the user approves. |
| M8 Admin System | Delivered (ads CRUD, user status, public active ads) | `/admin/ads`, `/admin/users`, `/ads/active` | Core UX target. Ad labelling and admin clarity. |

### 2.2 Extras → UX status

| Plan extra | Status | UX action |
|---|---|---|
| Customisable landing pages | `landingPage` is editable via `PATCH /users/me`; no landing-page picker or redirect behavior confirmed | Check `ProfilePage`/`Settings` and `HomePage`. If absent, report as a gap; implementing a picker/redirect is an improvement the user must approve. |
| Customisable profile skins | Delivered (`/skins`, apply/reset, purchase-owned) | `/skins` page: preview, owned/unowned state, apply/reset, skin visible on public profile. |
| Personal messaging | Schema only, no API | Do not build. Mark planned. |
| Multi-currency localized payment routing | Delivered mock-first (MYR/USD/SGD/JPY/EUR, routes local-my/apac/global, 6% default fee) | Currency selector, converted charge shown, MYR base shown, receipt includes route/fee. |

### 2.3 Functional requirements → UX checks

| Requirement group (plan) | UX acceptance |
|---|---|
| Registration, login/out, profile view/update, language, delete account | Forms use `Field` with server errors; language change takes effect immediately; delete requires `ConfirmButton` and password. |
| Subscription plans: create, view, subscribe, update, delete tiers; tipping | Creator can manage tiers; fan sees price, billing cycle, benefits, access state; self-subscription/self-tip errors are friendly. |
| Social posts: create, view, update, delete, interact | Composer, inline edit, owner/mod/admin controls, delete confirm. |
| Forum: create/participate/browse/edit/delete threads, categories, search | Category filter + `?q=` search visible; thread owner controls. |
| Admin: manage ads, user status, monitor | Ad status badges (`draft/active/paused/ended`), date window clarity, cannot change own status message. |
| Reporting | See M7 gap. |

### 2.4 Non-functional requirements → UX acceptance

| NFR (plan) | UX interpretation |
|---|---|
| Responsive UI | Usable at 1440, 768, 360 px; no horizontal scroll; nav collapses at 900 px. |
| Localization & multi-language | Four locales, keys at parity, layouts tolerate long strings, `document.documentElement.lang` synced. |
| Simple, skippable tutorial | `TutorialBanner` three-step card, skip persists via `PATCH /users/me/settings`, never reappears after dismissal. |
| Performance (fast responses) | Skeleton/spinner via `PageState`; no layout jump; pagination rather than endless loads. |
| Security & privacy (RBAC, encryption) | Role-aware nav and `RoleRoute`; unauthorized page copy; never leak admin links to non-admins; backend stays authoritative. |
| Reliability | Every network failure has an `InlineAlert` + retry; no blank screens. |
| Maintainability | Shared primitives, tokens in CSS, no copy-paste cards, tests for reusable components. |
| Accessibility (plan: usable, accessible tools) | Skip link, visible focus, tab roles, labelled fields, `role="alert"` on errors, light/dark contrast. |

## 3. Information architecture and navigation

As-built nav groups (role-filtered, defined in `frontend/src/config/navigation.js` and rendered by `Layout.js`): Explore (Home, Tiers, Items, Active ads), Community (Feed, Posts, Forum, Forum threads), My space (Profile, Settings, verified-only account/creator links), Operations (Admin dashboard/ads/users, Moderation). Duplicate forum-management links were removed and verified-only links require `accountStatus === 'active'`.

Original planned nav groups:

| Group | Links | Visible to |
|---|---|---|
| Discover | Home, Feed, Posts, Forum, Tiers, Items | everyone |
| Me | Profile, Settings, My subscriptions, My purchases, Skins, Tips | authenticated (verified-only actions gated) |
| Create | My tiers, My items | creator (items also admin) |
| Admin | Ads, Users | admin |
| Utility | Language switcher, notifications bell | per rules |
| Dev tools | Dev role switcher (non-prod only) | `/login` card, flag-gated |

Rules:

- Home is the hub and the stakeholder showcase; every delivered module is one click away.
- Anonymous users can browse public routes and see clear "sign in to subscribe/post" prompts instead of dead buttons.
- Pending (unverified) users see the verify banner and understandable reasons when blocked.
- Mobile menu must mirror desktop grouping and active-state behavior (backlog 1).

## 4. Honest handling of plan items without a backend

| Situation | Do | Don't |
|---|---|---|
| Plan feature has no mounted API (reader, gallery, reporting, messaging, comments, re-shares) | Show "Planned" badge on Home module catalogue; keep routes absent | Add fake buttons, mock data, or hardcoded demo content that looks real |
| Plan feature needs API change | Stop and report with the endpoint/response needed | Change backend by default |
| Plan feature exists only as stretch (separate Skin table, Stripe test mode) | Mention as backlog | Build it |
| Plan and as-built disagree (e.g. 32 CRUDs vs 24 CRUDs in the cost table; 8 vs 6 modules) | Report the conflict; follow the code | Silently pick one |

Note for reviewers: the original brief itself contains internal inconsistencies (Objective 2 says 8 modules / 32 CRUD functions, the cost table says 24 CRUDs across 6 modules, and the user-scope plan excludes M1/M2/M3/M7 plus landing page and messaging from the assignment build). The UX should reflect what is delivered and label the rest honestly.

## 5. Page-level UX spec (plan-traced)

Use the guide's page playbooks for structure; this adds the **plan reason** and **plan-specific acceptance**.

### Home `/`
- Plan link: Objective 1 (unified hub), stakeholder persona.
- Must: hero stating the one-hub value, role-aware quick actions, module catalogue with **Delivered / Planned** badges, public sign-up CTA, sponsored area only if ads exist.
- Accept: a new visitor understands in 5 seconds that art/posts/forum/memberships live in one place.

### Feed `/feed` and Posts `/posts`, `/posts/:id`
- Plan link: M5 microblogging; safe expression.
- Must: sort tabs (newest/relevance), `PostCard`, clearly styled sponsored cards with a "Sponsored" `StatusBadge`, composer for verified users, inline edit/delete with confirm.
- Accept: ads are never confused with organic posts; anonymous users see a sign-in prompt in place of the composer.

### Public profile `/u/:username`
- Plan link: creator monetization and fan discovery.
- Must: hero with `Avatar`, display name, bio, applied skin, stats, tabs for posts/tiers/items, display-only tier cards with CTA to `/tiers`.
- Accept: creator page works as a storefront; missing user shows `StatePage` 404.

### Tiers `/tiers` and Creator tiers `/creator/tiers`
- Plan link: Patreon-style tiers.
- Must: price, billing cycle, benefits, access badge, currency selector, subscribe action, self-subscription block message, creator CRUD with confirm and 409 conflict message.
- Accept: fan sees what they pay in chosen currency and the base MYR amount where relevant.

### Items `/items` and Creator items `/creator/items`
- Plan link: marketplace, commissions, skins.
- Must: type/creator filters, `ItemCard`, buy gated by `canAct`. Fix art styling mismatch for `commission|skin|tip|other` types (backlog 2) when touching this page and the user approves.
- Accept: item types are visually distinguishable.

### Checkout `/checkout/:id`, Tips `/tips`, Purchases `/purchases/me`, Subscriptions `/subscriptions/me`
- Plan link: multi-currency routing, low-fee transparency.
- Must: order summary, currency choice, **fee and route shown**, mock-failure toggle only in non-production, `ReceiptCard` with success/failed status tone, failed purchase still appears in history.
- Accept: the user can always answer "what did I pay, in what currency, and did it work?"

### Skins `/skins`
- Plan link: profile personalization extra.
- Must: browse, preview, owned vs not-owned, apply, reset, link to purchase flow.
- Accept: applying a skin visibly changes the profile.

### Forum `/forum`, `/forum/threads`, `/forum/threads/:id`
- Plan link: HoYoLAB-style discussion hub.
- Must: category list, category filter, search, thread cards, create thread, owner/admin edit/delete, admin-only category creation.
- Accept: empty categories and zero search results have helpful empty states.

### Admin `/admin/ads`, `/admin/users`
- Plan link: M8 admin system.
- Must: ad CRUD with date-window validation, status badges, confirm on delete, user status control with own-status protection, clear error text.
- Accept: only admins see these routes; denied users land on the unauthorized `StatePage`.

### Auth, Profile, Settings
- Plan link: M1, localization, age-gating, tutorial.
- Must: registration with `Field` errors, verification and reset flows, language/country/birth-date settings, delete account with password, tutorial skip.
- Accept: language change reflects without reload; legacy classes replaced.

### Unauthorized / 404
- `StatePage` with status eyebrow and home CTA; pending accounts get the verification message.

## 6. Cross-cutting UX requirements

### Safety and trust
- Label sponsored content everywhere it appears.
- Use neutral, non-blaming error copy (`errorCode(err)` mapping).
- Keep destructive actions behind confirmation: `ConfirmDialog` for forum flows, `ConfirmButton` for legacy/non-forum flows.
- When M7 exists, report entry points go on `PostCard`, thread cards and profiles; until then, record the gap.

### Localization and multi-ethnic inclusion
- Add every string to all four locales; keep key parity.
- Use `Intl`-style currency/date formatting where the code already does; do not hand-format.
- Test long strings (Malay, Japanese) in buttons, tabs and nav.
- Avoid culture-specific idioms in copy; keep tone friendly and inclusive.

### Monetization transparency
- Show platform fee (default 6%, configurable) and base MYR amount.
- Receipts show status, amount charged, currency, route and reference.
- Never show real payment fields; this build is mock-first.

### Accessibility
- Skip link, focus ring, ARIA tablist, labelled fields, alert roles.
- Color is never the only status signal; badges carry text.
- Respect `prefers-color-scheme`; verify contrast in both modes.

### Visual direction (ACG feel within the existing system)
- Keep tokens in `app.css`; refine accent/soft variants rather than introducing new frameworks.
- Card-forward, artwork-friendly layouts with generous media ratio; subtle anime/comic-inspired accents (rounded corners, bold headings) without copyrighted characters or imagery.
- Consistent iconography; avoid heavy animations; respect `prefers-reduced-motion`.

## 7. Regeneration playbook (short)

1. Read the guide, the handoff, `App.js`, target pages, `api/modules.js`.
2. Pick the mode: regenerate (rebuild primitives, shell, CSS, i18n, pages) or improve (one concern at a time).
3. Confirm the plan trace for the page in section 5; note any gap (section 4).
4. Stabilize data/mutations first; change visuals second.
5. Reuse `ui.js` primitives; extend only for shared patterns.
6. Localize all four languages; verify key parity.
7. Add tests for reusable components; check 1440/768/360 and light/dark.
8. Run verification commands from the guide, section 7.
9. Fill the handoff report template (guide, section 8) and add a **Plan alignment** line for each page touched.

## 8. Stop conditions (additive to the guide)

Stop and report if:

- A UX change would imply a feature the backend does not have (reader, gallery, reporting, messaging, comments, re-shares).
- The plan promises something the as-built system contradicts.
- A string cannot be localized cleanly in all four languages.
- A new dependency, backend route, or response-shape change seems necessary.
- Branch is not `dev`, or the worktree has unexplained changes in files you need to touch.

## 9. Plan-alignment acceptance checklist

- [ ] Home explains the one-hub value and marks delivered vs planned modules honestly.
- [ ] Every persona (creator, fan, admin, evaluator) has an obvious path from Home.
- [ ] Sponsored content is labelled; payments show fee, currency, status.
- [ ] Skippable tutorial works and persists.
- [ ] Language switching works in en/ms/zh/ja with key parity and no hardcoded strings.
- [ ] No fake features for M2, M3, M7 or messaging.
- [ ] Role-aware nav; unauthorized and pending states are understandable.
- [ ] 1440/768/360, light/dark, keyboard-only checks done.
- [ ] Frontend tests and production build pass; `git diff --check` clean.
- [ ] Gaps and backlog reported, not silently fixed.

## 10. Prompt-ready instruction for another agent

```text
Regenerate or improve the ACG frontend UX so it matches the original assignment
plan: a single, safe, multi-language hub for ACG creators and fans, with
transparent monetization and role-aware navigation.

Read UX_REGENERATION_GUIDE.md, PRODUCT_AGENT_HANDOFF.md and UX_ORIGINAL_PLAN_BRIEF.md
first. Work on the dev branch only. Use plain React and CSS, no new dependencies.
Preserve routes, guards, API wrappers and behavior. Reuse ui.js primitives and
app.css tokens. Keep loading/empty/error/retry/disabled states. Localize every
string in en, ms, zh, ja. Do not build features that have no backend (reader,
gallery, reporting, messaging, comments); label them Planned and report the gap.
Do not commit. Verify with frontend tests, production build, git diff --check,
/health, /dev/deliverables.html and the 7-check smoke suite, then submit the
handoff report with a Plan alignment line per page.
```
