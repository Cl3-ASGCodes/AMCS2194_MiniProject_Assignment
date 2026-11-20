import { Link } from 'react-router-dom';
import Field from './Field';

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted page-description">{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

export function Shelf({ title, description, actions, children }) {
  return (
    <section className="shelf">
      <div className="shelf-head">
        <div>
          {title && <h2>{title}</h2>}
          {description && <p className="muted">{description}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          className={value === tab.value ? 'tab active' : 'tab'}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function InlineAlert({ tone = 'info', children }) {
  const resolved = ['info', 'success', 'warning', 'error'].includes(tone) ? tone : 'info';
  return <div className={`alert ${resolved}`} role={resolved === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function StatusBadge({ tone = 'neutral', children }) {
  const resolved = ['neutral', 'info', 'success', 'warning', 'error'].includes(tone) ? tone : 'neutral';
  return <span className={`status-badge ${resolved}`}>{children}</span>;
}

export function Avatar({ name = '', src, size = '' }) {
  const initial = String(name || '?').trim().charAt(0).toUpperCase();
  return src
    ? <img className={`avatar ${size}`.trim()} src={src} alt="" />
    : <span className={`avatar placeholder ${size}`.trim()} aria-hidden="true">{initial}</span>;
}

export function PostCard({ post, badge, authorLabel, mediaLabel, viewLabel, detailTo, actions, children }) {
  const author = post.displayName || post.username || (authorLabel ? `${authorLabel} ${post.authorId}` : '');
  return (
    <article className="post-card">
      <div className="post-head">
        <Avatar name={author || post.username || post.authorId} src={post.avatarUrl} />
        <div className="post-identity">
          <strong>{author}</strong>
          <span className="muted">@{post.username || post.authorId}</span>
        </div>
        {badge && <StatusBadge>{badge}</StatusBadge>}
      </div>
      <p className="post-content">{post.postContent}</p>
      {post.mediaUrl && (
        <a className="post-media-link" href={post.mediaUrl} target="_blank" rel="noreferrer">{mediaLabel}</a>
      )}
      <div className="post-foot">
        {detailTo && <Link to={detailTo}>{viewLabel}</Link>}
        {actions}
      </div>
      {children}
    </article>
  );
}

export function ItemCard({ item, badge, creatorLabel, priceLabel, buyLabel, buyTo, canBuy }) {
  const type = item.itemType || 'other';
  return (
    <article className="item-card">
      <div className={`item-art type-${type}`}>
        <span>{String(item.itemName || '?').trim().charAt(0).toUpperCase()}</span>
        {badge && <StatusBadge>{badge}</StatusBadge>}
      </div>
      <div className="item-card-body">
        <h3>{item.itemName}</h3>
        <p className="muted clamp-two">{item.description}</p>
        <div className="item-card-meta">
          <span>{creatorLabel}: {item.creatorId}</span>
          <strong>{priceLabel}: {item.price}</strong>
        </div>
        {canBuy && buyTo && <Link className="btn block" to={buyTo}>{buyLabel}</Link>}
      </div>
    </article>
  );
}

export function TierCard({
  tier,
  cycleLabel,
  benefitsLabel,
  accessLabel,
  hasAccess,
  currencyLabel,
  currencies,
  currency,
  onCurrencyChange,
  subscribeLabel,
  onSubscribe,
  busy,
  canSubscribe,
  error,
}) {
  return (
    <article className="tier-card">
      <div className="tier-head">
        <div>
          <p className="eyebrow">{cycleLabel}</p>
          <h3>{tier.tierName}</h3>
        </div>
        <StatusBadge tone={hasAccess ? 'success' : 'neutral'}>{accessLabel}</StatusBadge>
      </div>
      <div className="tier-price"><strong>{tier.price}</strong><span>{currency}</span></div>
      <p className="muted">{benefitsLabel}</p>
      <p className="tier-benefits">{tier.benefits}</p>
      {canSubscribe && (
        <div className="tier-actions">
          <Field
            as="select"
            label={currencyLabel}
            value={currency}
            onChange={(event) => onCurrencyChange(event.target.value)}
          >
            {currencies.map((option) => <option key={option} value={option}>{option}</option>)}
          </Field>
          <button type="button" className="block" disabled={busy} onClick={onSubscribe}>
            {busy ? '…' : subscribeLabel}
          </button>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
        </div>
      )}
    </article>
  );
}

export function ReceiptCard({ title, rows, tone = 'success' }) {
  return (
    <section className="card receipt-card">
      <div className="receipt-head">
        <h2>{title}</h2>
        <StatusBadge tone={tone}>{rows[0]?.value}</StatusBadge>
      </div>
      <dl className="receipt-grid">
        {rows.slice(1).map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function StatePage({ eyebrow, title, description, actionLabel, actionTo = '/', children }) {
  return (
    <section className="card narrow state-page">
      <div className="state-mark" aria-hidden="true">ACG</div>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      <p className="muted">{description}</p>
      {children}
      {actionLabel && <Link className="btn block" to={actionTo}>{actionLabel}</Link>}
    </section>
  );
}
