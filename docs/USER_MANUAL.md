# ACG Platform — User Manual

This manual describes what users see and can do. For setup see
[Construction](CONSTRUCTION.md); for architecture see [Implementation](IMPLEMENTATION.md).

## Roles at a glance

| Role | What it unlocks |
|---|---|
| Guest (signed out) | Home, Library, Gallery, Tiers, Items, Feed, Forum, Posts, public profiles, Active Ads |
| User (signed in, unverified) | + profile, settings, messages, reports |
| User (verified/active) | + subscriptions, purchases, skins, tips, checkout |
| Creator (+verified) | + creator dashboard, content hub, tier/item management |
| Moderator (`moderator`, `post_moderator`, `forum_moderator`, `forum_owner`) | Moderation queue |
| Admin | + admin dashboard, ads management, user management |

## Demo accounts

Seeded demo accounts (password `Demo1234!` unless changed) cover every role —
see the table in [Construction](CONSTRUCTION.md#demo-accounts).
`aria_creator` (harbour-noir comic + novel) and `kenji_author` (fantasy manga)
both have tiers, marketplace items, artwork, and three-chapter tagged library
series; `jordan_reader` follows both, holds two subscriptions, and has
purchases/tips/comments; `mod_taylor` has open, reviewing, and resolved demo
reports; `demo_admin` is an administrator. Forum threads, feed posts, and a
DM conversation between Jordan and Aria are seeded too.

## Accounts & authentication

- **Register** (`/register`) → verify via the email link (`/verify-email`) →
  you become *verified* and unlock purchases, tips, skins, and creator tools.
- **Login** (`/login`) accepts username or email. **Forgot password**
  (`/forgot-password`) → reset link by email (`/reset-password`).
- **Settings** (`/settings`): profile/language/country, landing-page preference
  (choose which page Home sends you to once per session), and account options.
- **Language** switcher in the top bar: English, Bahasa Melayu, 中文， 日本語.
- **Public profiles** live at `/u/:username`; your own profile is `/profile`.
- The old developer “role switcher” on the login page has been removed — use
  the seeded demo accounts above instead.

## Navigation on every device

The same destinations are available everywhere; only the chrome changes:

| Device | Navigation | Search |
|---|---|---|
| PC (wide) | Left rail with grouped links (Explore, Community, My Space, Operations) + build-status footer | Top-bar search button (`Ctrl/Cmd+K`) |
| Tablet (≤1099px) | Icon-only rail; hover/tap an icon for its label | Top-bar search |
| Phone portrait | Bottom bar: **Home · Feed · Forum · Items · Menu**. **Menu** opens a full-screen sheet with *every* destination | Inside the **Menu** sheet (top-bar search icon is hidden in portrait to free header space) |
| Phone landscape | Compact bottom bar and top bar so content gets the short screen height | Compact top-bar icon, or Menu sheet |

Notifications (bell) and your avatar menu (profile, settings, logout) are in the
top bar on all devices.

## Home (`/`)

Hero, quick-action cards (Tiers, Items, Feed, Tips, creator/admin shortcuts by
role), and discovery shelves for artwork, items, tiers, and ads. Shelves scroll
horizontally on PC/tablet landscape and stack on phone portrait. If you set a
landing-page preference, you are redirected there once per login session.

## Library & reader (`/library`, `/contents/:id`, `/read/:id/:chapter`)

- Browse comics and novels; cards show **tags** (up to 3, “+N” for more),
  creator, and type. Filter by type/tags/search as available.
- Pressing a card opens the **item information page**: cover, synopsis, tags,
  creator, chapter count, and the full **chapter list**.
- Pressing a chapter (or “Read now”) opens the reader as an **overlay on the
  same page** (no navigation); the standalone reader is at
  `/read/:contentId/:chapterNumber`. Comics render page images; novels render
  text. On phones the reader is full-screen (`100dvh`) with wrapping controls.

## Artwork gallery (`/artworks`)

Browse artwork cards, open a detail/lightbox view, filter by creator/tags.

Creator artwork is managed from the creator content hub (see below).

## Marketplace: tiers, items, purchases, skins, tips

- **Tiers** (`/tiers`): subscription tiers **grouped by creator** in a
  horizontally scrolling row of uniform cards. Subscribe from a creator’s tier.
- **Items** (`/items`): marketplace items in a grid whose page size adapts to
  your viewport (page count changes with screen size and the filter rail).
  Filtering resets you to page 1; result counts are shown.
- **Checkout** (`/checkout/:id`, verified users): pay via Stripe; tips
  (`/tips`) support creators directly. Payments are confirmed by Stripe
  webhooks — keep the tab open until you see confirmation.
- **My subscriptions / purchases** (`/subscriptions/me`, `/purchases/me`):
  history of what you bought/subscribe to.
- **Skins** (`/skins`): pick/apply a profile skin you own.

## Feed, posts & forum

- **Feed** (`/feed`) and **Posts** (`/posts`, `/posts/:id`): microblog posts,
  follows, likes/comments where shown, media uploads.
- **Forum** (`/forum` categories → `/forum/threads` → `/forum/threads/:id`):
  threaded discussion with replies; forum owners/editors can pin/lock/manage
  per permissions.

## Messages (`/messages`)

Direct messages with an inbox of conversation partners:

- Send a message; first contact may create a **message request** the other
  user accepts.
- **Block / unblock** a user (`/messages/:userId/block`) and see/send state
  (`…/state`): after blocking, messaging is gated until unblocked.
- Select a partner from the inbox (sidebar) to open that conversation; the
  chat stays empty until a conversation is explicitly opened.
- History, blocks, and requests persist in the database and survive restarts.

## Notifications

The bell in the top bar lists notifications; unread items are marked. On
phones the panel becomes a fixed sheet under the header.

## Reporting & moderation

- **Report** content/users from report actions; track your reports at
  `/reports` (open → reviewing → resolved/dismissed).
- **Moderators** work the queue at `/moderation` (verified moderation roles):
  review evidence, hide/remove content, resolve or dismiss reports.

## Creator tools (verified creators/admins as noted)

| Page | Purpose |
|---|---|
| `/creator/dashboard` | Creator overview/stats |
| `/creator/content` | Publish/manage comics, novels, chapters, artwork |
| `/creator/tiers` | Create/edit subscription tiers |
| `/creator/items` | Create/edit marketplace items |

## Admin tools (admins)

| Page | Purpose |
|---|---|
| `/admin/dashboard` | Platform dashboard/metrics |
| `/admin/ads` | Manage ads shown across the site |
| `/admin/users` | User management and role grants |

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| “Unverified” — cannot buy/tip/use skins | Verify your email first; purchases, tips, skins, checkout and creator tools require an active (verified) account. |
| Cannot find a page on my phone | Tap **Menu** in the bottom bar — it lists every destination, including Library, Gallery, Tiers, Messages, Settings, and tools for your role. |
| Search icon missing on phone portrait | Intentional: search lives in the Menu sheet in portrait. Landscape and larger screens keep the top-bar search. |
| Login works but demo data is missing | Run the demo seeder (see Construction) — it is idempotent, so re-running is safe. |
| Reader looks cropped on a small phone | The portrait reader is full-screen; rotate to landscape for wider pages, or use pinch/scroll as provided. |
| Payment succeeded but item not listed | Refresh Purchases after the Stripe webhook lands (a few seconds); check you paid with the verified account. |
