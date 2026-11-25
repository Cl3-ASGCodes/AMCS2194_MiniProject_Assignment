# ERD changes (current branch)

Apply these to the class-diagram ERD. Baseline migration: `20261117000001-schema-additions.js`. Additive social/moderation migrations: `20261121120000-roles-moderation.js`, `20261122000000-engagement-access.js`, `20261122120000-moderation-enforcement.js`, `20261122130000-add-legal-case-items-updated-at.js`, and `20261123120000-add-forum-reply-parent.js`.

## Columns added to existing entities

```mermaid
erDiagram
    User {
        string language "default en"
        date birth_date "age gate"
        string country "ISO alpha-2, retention + age rules"
        boolean tutorial_dismissed
        timestamp deleted_at "starts retention window"
        string avatar_url "storage key"
        string stripe_account_id
    }
    RefreshToken {
        string family_id "theft detection"
        string ip
        string user_agent
    }
    SubscriptionTier {
        string currency
        string stripe_price_id
    }
    UserSubscription {
        string stripe_subscription_id
    }
    Purchase {
        string currency
        numeric platform_fee
    }
    Report {
        string category "inappropriate | cyberbullying | copyright | scam | other"
        int reviewed_by FK
        text resolution_note
        timestamp resolved_at
    }
    Content {
        int tier_id FK "NULL = free, else min tier"
        boolean is_mature
    }
    ArtworkPost {
        boolean is_mature
    }
```

## New entities

```mermaid
erDiagram
    EmailVerification { int id PK  int user_id FK  string token_hash  timestamp expires_at  timestamp used_at }
    PasswordReset { int id PK  int user_id FK  string token_hash  timestamp expires_at  timestamp used_at }
    AuditLog { int log_id PK  int actor_id FK  string action  string target_type  string target_id  json meta  string ip  string request_id }
    Notification { int notification_id PK  int user_id FK  string type  json payload  timestamp read_at }
    Tag { int tag_id PK  string name  string slug  string type }
    Tagging { int tagging_id PK  int tag_id FK  string taggable_type  int taggable_id }
    ChapterPage { int page_id PK  int chapter_id FK  int page_number  string media_url  int width  int height }
    Tip { int tip_id PK  int from_user_id FK  int to_creator_id FK  numeric amount  string currency  numeric platform_fee  string payment_status }
    Commission { int commission_id PK  int client_id FK  int creator_id FK  string title  numeric price  string status  string payment_status }
    Comment { int comment_id PK  int user_id FK  string target_type  int target_id  int parent_id FK  text body }
    ForumReply { int reply_id PK  int thread_id FK  int user_id FK  text body }
    Like { int like_id PK  int user_id FK  string target_type  int target_id }
    Follow { int follow_id PK  int follower_id FK  int following_id FK }
    Share { int share_id PK  int user_id FK  int post_id FK  string comment }
    ModerationViolation { int violation_id PK  int user_id FK  int report_id FK  string violation_type  string severity  string action_taken  int confirmed_by FK  timestamp confirmed_at  text resolution_note }
    ModerationEvidence { int evidence_id PK  int report_id FK  string kind  string title  text content_snapshot  string storage_key  string sha256  int captured_by FK  boolean legal_hold  json metadata  timestamp captured_at }
    ModerationLegalCase { int case_id PK  string case_reference  string title  string status  text snapshot_json  string sha256  int created_by FK }
    ModerationLegalCaseItem { int item_id PK  int case_id FK  int report_id FK  int evidence_id FK }

    User ||--o{ EmailVerification : "verifies with"
    User ||--o{ PasswordReset : "resets with"
    User ||--o{ RefreshToken : "sessions"
    User |o--o{ AuditLog : "acts (SET NULL)"
    User ||--o{ Notification : "receives"
    Tag ||--o{ Tagging : "applied as"
    Chapter ||--o{ ChapterPage : "has pages"
    User ||--o{ Tip : "sends"
    User ||--o{ Tip : "receives"
    User ||--o{ Commission : "orders"
    User ||--o{ Commission : "fulfils"
    User ||--o{ Comment : "writes"
    Comment |o--o{ Comment : "replies to"
    ForumThread ||--o{ ForumReply : "has"
    User ||--o{ ForumReply : "writes"
    User ||--o{ Like : "gives"
    User ||--o{ Follow : "follows"
    User ||--o{ Follow : "followed by"
    User ||--o{ Share : "shares"
    FeedPost ||--o{ Share : "shared as"
    SubscriptionTier |o--o{ Content : "gates"
    User |o--o{ Report : "reviews"
    User ||--o{ ModerationViolation : "is subject of"
    User |o--o{ ModerationViolation : "confirmed by"
    Report ||--o| ModerationViolation : "recorded as"
    Report ||--o{ ModerationEvidence : "preserved as"
    User |o--o{ ModerationEvidence : "captured by"
    User |o--o{ ModerationLegalCase : "prepares"
    ModerationLegalCase ||--o{ ModerationLegalCaseItem : "contains"
    Report |o--o{ ModerationLegalCaseItem : "included in"
    ModerationEvidence |o--o{ ModerationLegalCaseItem : "included in"
```

Polymorphic links (no FK, like `Report.target_*`): `Tagging.taggable_*`, `Comment.target_*`, `Like.target_*`.
All four moderation tables use `created_at` and `updated_at`; the follow-up migration adds `moderation_legal_case_items.updated_at` for Sequelize timestamp parity.
Legal case snapshots are immutable JSON plus a SHA-256 digest; exports render that snapshot as JSON or CSV without regenerating it.
Storage columns (`media_url`, `avatar_url`, `cover_image`) hold object keys; the API turns them into URLs at read time.
