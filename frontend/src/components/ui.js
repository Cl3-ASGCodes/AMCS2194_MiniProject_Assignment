import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Field from './Field';
import Modal from './Modal';

export { Modal };
export { default as Skeleton } from './Skeleton';

export const formatMoney = (value, currency = 'MYR', language = 'en') => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value ?? '');
  try {
    return new Intl.NumberFormat(language, {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(currency === 'JPY' ? 0 : 2)} ${currency}`;
  }
};

export const formatDate = (value, language = 'en') => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export const formatNumber = (value, language = 'en', options = {}) => {
  const numeric = Number(value ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  try {
    return new Intl.NumberFormat(language, options).format(safe);
  } catch {
    return String(safe);
  }
};

export const formatPercent = (value, digits = 2) => {
  const numeric = Number(value ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `${safe.toFixed(digits)}%`;
};

export const translatedLabel = (t, path, fallback) => {
  if (typeof t !== 'function') return fallback;
  try {
    const translated = t(path);
    return translated === path ? fallback : translated;
  } catch {
    return fallback;
  }
};

const ITEM_TYPE_LABEL_PATHS = {
  commission: 'items.commission',
  skin: 'items.skin',
  tip: 'items.tipType',
  other: 'items.other',
};

export const itemTypeLabel = (t, value) => {
  const type = String(value ?? '').trim().toLowerCase() || 'other';
  const label = translatedLabel(t, ITEM_TYPE_LABEL_PATHS[type] || ITEM_TYPE_LABEL_PATHS.other, type);
  return String(label || type || 'other');
};

export function LimitedText({ as: Tag = 'span', children, className = '', title, ...props }) {
  if (typeof children !== 'string' && typeof children !== 'number') {
    return <Tag className={className} title={title} {...props}>{children}</Tag>;
  }
  const text = String(children);
  return <Tag className={`truncate ${className}`.trim()} title={title ?? text} {...props}>{text}</Tag>;
}

export function Money({ value, currency = 'MYR' }) {
  const { i18n } = useTranslation();
  return <>{formatMoney(value, currency, i18n.language)}</>;
}

export function FeeBreakdown({ charge, compact = false }) {
  const { t } = useTranslation();
  if (!charge) return null;
  return (
    <div className="fee-breakdown">
      {!compact && <h3>{t('ux.paymentBreakdown')}</h3>}
      <div className="payment-summary">
        <div className="summary-row"><span>{t('ux.baseMYR')}</span><strong><Money value={charge.amountBaseMYR} currency="MYR" /></strong></div>
        <div className="summary-row"><span>{t('ux.platformFee')}</span><strong><Money value={charge.platformFeeMYR} currency="MYR" /></strong></div>
        {charge.route && <div className="summary-row"><span>{t('ux.paymentRoute')}</span><strong className="route-pill" title={charge.route}>{charge.route}</strong></div>}
        <div className="summary-row"><span>{t('checkout.amountCharged')}</span><strong><Money value={charge.amountCharged} currency={charge.currency || 'MYR'} /></strong></div>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow wrap-anywhere">{eyebrow}</p>}
        <LimitedText as="h1">{title}</LimitedText>
        {description && <p className="muted page-description wrap-anywhere">{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

export function KpiCard({ label, value, hint, tone = 'neutral', className = '' }) {
  return (
    <article className={`kpi-card ${className}`.trim()}>
      <p className="eyebrow wrap-anywhere">{label}</p>
      <strong className="kpi-value wrap-anywhere">{value}</strong>
      {hint && <span className="kpi-hint"><StatusBadge tone={tone}>{hint}</StatusBadge></span>}
    </article>
  );
}

export function MiniBar({ value, max = 100, label, ariaLabel, className = '' }) {
  const numeric = Number(value ?? 0);
  const bounded = Number.isFinite(numeric) ? Math.max(0, Math.min(max, numeric)) : 0;
  const width = max > 0 ? (bounded / max) * 100 : 0;
  return (
    <span className={`ctr-cell ${className}`.trim()} role={ariaLabel ? 'img' : undefined} aria-label={ariaLabel}>
      <span className="mini-bar" aria-hidden="true"><span style={{ width: `${width}%` }} /></span>
      <span>{label ?? value}</span>
    </span>
  );
}

export function DataTable({ columns = [], rows = [], rowKey, ariaLabel, className = '' }) {
  const keyFor = (row, index) => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    if (rowKey && row?.[rowKey] !== undefined) return row[rowKey];
    return row?.id ?? index;
  };
  return (
    <div className={`table-wrap data-table-wrap ${className}`.trim()}>
      <table className="data-table" aria-label={ariaLabel}>
        <thead>
          <tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={keyFor(row, index)}>
              {columns.map((column) => (
                <td key={column.key} className={column.className || undefined}>
                  {typeof column.render === 'function' ? column.render(row, index) : row?.[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionPanel({ title, description, actions, children, className = '' }) {
  return (
    <section className={`card section-panel ${className}`.trim()}>
      <div className="shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Hero({ eyebrow, title, description, actions, children }) {
  return (
    <section className="hero">
      {eyebrow && <p className="eyebrow wrap-anywhere">{eyebrow}</p>}
      <LimitedText as="h1">{title}</LimitedText>
      {description && <p className="wrap-anywhere">{description}</p>}
      {(actions || children) && <div className="hero-actions">{actions}{children}</div>}
    </section>
  );
}

export function ChipFilter({ options, value, onChange, label }) {
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {options.map((option) => {
        const optionValue = typeof option === 'string' ? option : option.value;
        const optionLabel = typeof option === 'string' ? option : option.label;
        return (
          <button
            key={optionValue}
            type="button"
            className={value === optionValue ? 'chip active' : 'chip'}
            aria-pressed={value === optionValue}
            onClick={() => onChange(optionValue)}
          >
            <LimitedText>{optionLabel}</LimitedText>
          </button>
        );
      })}
    </div>
  );
}

export function Shelf({ title, description, actions, children }) {
  return (
    <section className="shelf">
      <div className="shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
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
          <LimitedText>{tab.label}</LimitedText>
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ text, children, className = '' }) {
  return (
    <div className={`state-block ${className}`.trim()}>
      <div className="empty-art" aria-hidden="true">ACG</div>
      <p className="muted wrap-anywhere">{text}</p>
      {children}
    </div>
  );
}

export function InlineAlert({ tone = 'info', children }) {
  const resolved = ['info', 'success', 'warning', 'error'].includes(tone) ? tone : 'info';
  return <div className={`alert ${resolved} wrap-anywhere`} role={resolved === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel, cancelLabel, tone = 'warning', busy = false }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      size="narrow"
      tone={tone}
      footer={(
        <>
          <button type="button" className="ghost" onClick={onClose} disabled={busy}>{cancelLabel || t('common.cancel')}</button>
          <button type="button" className={tone === 'error' ? 'danger-btn' : 'btn'} onClick={onConfirm} disabled={busy}>{confirmLabel || t('common.confirm')}</button>
        </>
      )}
    >
      <p className="wrap-anywhere">{message}</p>
    </Modal>
  );
}

export function StatusDialog({ open, onClose, title, message, tone = 'info' }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      size="narrow"
      tone={tone}
      footer={<button type="button" className="btn" onClick={onClose}>{t('common.close')}</button>}
    >
      <InlineAlert tone={tone}>{message}</InlineAlert>
    </Modal>
  );
}

export function StatusBadge({ tone = 'neutral', children }) {
  const resolved = ['neutral', 'info', 'success', 'warning', 'error'].includes(tone) ? tone : 'neutral';
  return <span className={`status-badge ${resolved}`}><LimitedText>{children}</LimitedText></span>;
}

export function Avatar({ name = '', src, size = '' }) {
  const initial = String(name || '?').trim().charAt(0).toUpperCase();
  return src
    ? <img className={`avatar ${size}`.trim()} src={src} alt="" />
    : <span className={`avatar placeholder ${size}`.trim()} aria-hidden="true">{initial}</span>;
}

export function AuthorLink({ author, authorId, username, displayName, avatarUrl, size = '', compact = false, to, className = '' }) {
  const { t } = useTranslation();
  const identity = author || {};
  const id = authorId ?? identity.id ?? identity.authorId ?? identity.userId;
  const handle = username ?? identity.username;
  const name = displayName ?? identity.displayName ?? handle ?? id;
  const src = avatarUrl ?? identity.avatarUrl;
  const destination = to || (handle ? `/u/${encodeURIComponent(handle)}` : id != null ? `/posts?authorId=${encodeURIComponent(id)}` : null);
  const content = (
    <>
      <Avatar name={name} src={src} size={size} />
      <span className="author-link-text">
        <LimitedText>{name}</LimitedText>
        {!compact && handle && <LimitedText className="muted">@{handle}</LimitedText>}
      </span>
    </>
  );
  const classes = `author-link ${className}`.trim();
  return destination
    ? <Link className={classes} to={destination} aria-label={`${t('social.viewProfile')}: ${name}`}>{content}</Link>
    : <span className={classes}>{content}</span>;
}

export function EngagementBar({ post = {}, canAct = false, busy = false, liked = false, onLike, onComment, onShare }) {
  const { t, i18n } = useTranslation();
  const number = (value) => formatNumber(value, i18n.language);
  const count = (value) => (value == null ? null : <span className="engagement-count">{number(value)}</span>);
  return (
    <div className="engagement-bar" aria-label={t('social.engagement')}>
      <button
        type="button"
        className={`engagement-button ${liked ? 'active' : ''}`}
        disabled={!canAct || busy || !onLike}
        aria-pressed={liked}
        onClick={() => onLike?.(post)}
      >
        <span aria-hidden="true">♥</span> {liked ? t('social.liked') : t('social.like')}
        {count(post.likeCount)}
      </button>
      <button
        type="button"
        className="engagement-button"
        disabled={!canAct || !onComment}
        onClick={() => onComment?.(post)}
      >
        <span aria-hidden="true">↩</span> {t('social.comment')}
        {count(post.commentCount)}
      </button>
      <button
        type="button"
        className="engagement-button"
        disabled={!canAct || busy || !onShare}
        onClick={() => onShare?.(post)}
      >
        <span aria-hidden="true">↻</span> {t('social.repost')}
        {count(post.shareCount)}
      </button>
    </div>
  );
}

export function LockedContent({
  eyebrow,
  title,
  excerpt,
  actionLabel,
  onAction,
  actionTo,
  fallbackLabel,
  viewLabel,
  detailTo,
  children,
  className = '',
}) {
  const { t } = useTranslation();
  const label = actionLabel || fallbackLabel || t('social.unlock');
  return (
    <div className={`locked-content ${className}`.trim()}>
      <div className="locked-teaser" aria-label={t('social.lockedTeaser')}>
        <span className="lock-glyph" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1Zm2 0h6V8a3 3 0 0 0-6 0v2Zm2 5v2h2v-2h-2Z" /></svg>
        </span>
        <p className="eyebrow">{eyebrow || t('social.locked')}</p>
        {title && <p className="locked-title wrap-anywhere">{title}</p>}
        <p className="clamp-two wrap-anywhere">{excerpt || t('social.lockedExcerpt')}</p>
      </div>
      <div className="post-foot locked-actions">
        {onAction
          ? <button type="button" className="btn" onClick={onAction}>{label}</button>
          : actionTo
            ? <Link className="btn" to={actionTo}>{label}</Link>
            : <span className="muted">{label}</span>}
        {viewLabel && detailTo && <Link className="link" to={detailTo}>{viewLabel}</Link>}
      </div>
      {children}
    </div>
  );
}

export function LockedPostCard({ post, badge, subscribeTo, onSubscribe, subscribeLabel, viewLabel, detailTo, children }) {
  const { t } = useTranslation();
  const access = post.access || {};
  const actionLabel = subscribeLabel || (access.requiredTierName
    ? t('social.unlockWith', { tier: access.requiredTierName })
    : t('social.unlock'));
  return (
    <article className="post-card locked-post">
      <div className="post-head">
        <AuthorLink author={post.author} authorId={post.authorId} />
        {badge && <StatusBadge>{badge}</StatusBadge>}
        <StatusBadge tone="warning">{t('social.locked')}</StatusBadge>
      </div>
      <LockedContent
        eyebrow={post.teaser?.title || t('social.lockedPost')}
        excerpt={post.teaser?.excerpt || t('social.lockedExcerpt')}
        actionLabel={onSubscribe || subscribeTo ? actionLabel : null}
        fallbackLabel={t('social.subscriptionRequired')}
        onAction={onSubscribe ? () => onSubscribe(post) : null}
        actionTo={subscribeTo}
        viewLabel={viewLabel}
        detailTo={detailTo}
      >
        {children}
      </LockedContent>
    </article>
  );
}

const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|svg)$/i;

const isImageMedia = (post) => {
  const type = [post?.mediaType, post?.mediaContentType, post?.contentType, post?.mimeType].find(Boolean);
  if (type && /image\//i.test(String(type))) return true;
  if (!post?.mediaUrl) return false;
  try {
    const { pathname } = new URL(post.mediaUrl, typeof window === 'undefined' ? 'http://localhost' : window.location.href);
    return IMAGE_EXTENSION.test(pathname);
  } catch {
    return IMAGE_EXTENSION.test(String(post.mediaUrl).split(/[?#]/)[0]);
  }
};

export function PostCard({
  post = {}, badge, authorLabel, mediaLabel, mediaAlt, content, translation, viewLabel, detailTo, actions, children,
  showEngagement = false, canEngage = false, engagementBusy = false, onLike, onComment, onShare,
}) {
  const { t } = useTranslation();
  if (post.locked) {
    return (
      <LockedPostCard
        post={post}
        badge={badge}
        subscribeTo={post.subscribeTo}
        onSubscribe={post.onSubscribe}
        viewLabel={viewLabel}
        detailTo={detailTo}
      >
        {children}
      </LockedPostCard>
    );
  }
  const authorName = post.author?.displayName || post.author?.username || post.displayName
    || post.username || (authorLabel ? `${authorLabel} ${post.authorId}` : '');
  return (
    <article className="post-card">
      <div className="post-head">
        <AuthorLink
          author={post.author}
          authorId={post.authorId}
          username={post.username}
          displayName={post.displayName || authorName}
          avatarUrl={post.avatarUrl}
        />
        {badge && <StatusBadge>{badge}</StatusBadge>}
      </div>
      <p className="post-content wrap-anywhere">{content !== undefined ? content : post.postContent}</p>
      {post.mediaUrl && (isImageMedia(post) ? (
        <img className="post-media-image" src={post.mediaUrl} loading="lazy" alt={mediaAlt || post.mediaAlt || t('posts.mediaAlt')} />
      ) : (
        <a className="post-media-link" href={post.mediaUrl} target="_blank" rel="noreferrer">
          <LimitedText title={post.mediaUrl}>{mediaLabel}</LimitedText>
        </a>
      ))}
      {translation !== undefined && translation !== null && (
        <div className="post-translation wrap-anywhere">{translation}</div>
      )}
      {(showEngagement || onLike || onComment || onShare) && (
        <EngagementBar
          post={post}
          canAct={canEngage}
          busy={engagementBusy}
          liked={!!post.likedByMe}
          onLike={onLike}
          onComment={onComment}
          onShare={onShare}
        />
      )}
      <div className="post-foot">
        {detailTo && <Link to={detailTo}>{viewLabel}</Link>}
        {actions}
      </div>
      {children}
    </article>
  );
}

export function ItemCard({ item, badge, badgeTone = 'neutral', creatorLabel, priceLabel, buyLabel, buyTo, canBuy, typeLabel, freeLabel, artIcon, creator }) {
  const type = String(item.itemType || 'other').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'other';
  const isFree = Number(item.price) === 0;
  const descriptionTitle = typeof item.description === 'string' ? item.description : undefined;
  return (
    <article className="item-card">
      <div className={`item-art type-${type}`}>
        <span><LimitedText>{artIcon || String(item.itemName || '?').trim().charAt(0).toUpperCase()}</LimitedText></span>
        {badge && <StatusBadge tone={badgeTone}>{badge}</StatusBadge>}
      </div>
      <div className="item-card-body">
        <LimitedText as="h3">{item.itemName}</LimitedText>
        <p className="muted clamp-two wrap-anywhere" title={descriptionTitle}>{item.description}</p>
        <div className="item-card-meta wrap-anywhere">
          <span className="item-creator">{creatorLabel}: <AuthorLink author={creator || item.creator} authorId={item.creatorId} compact /></span>
          <span>{typeLabel || type}</span>
          <strong className={isFree ? 'free-label' : ''}>{isFree && freeLabel ? freeLabel : <>{priceLabel}: <Money value={item.price} currency="MYR" /></>}</strong>
        </div>
        {canBuy && buyTo && <Link className="btn block" to={buyTo}><LimitedText>{buyLabel}</LimitedText></Link>}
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
  baseLabel,
  selectedCurrencyLabel,
  tipTo,
  tipLabel,
  onTip,
  hideCurrency = false,
  preview = false,
  previewLabel,
}) {
  const { t } = useTranslation();
  const benefitsTitle = typeof tier.benefits === 'string' ? tier.benefits : undefined;
  const priceCurrency = tier.currency || 'MYR';
  return (
    <article className={`tier-card ${preview ? 'tier-preview' : ''}`.trim()}>
      <div className="tier-head">
        <div>
          <p className="eyebrow wrap-anywhere">{cycleLabel}</p>
          <LimitedText as="h3">{tier.tierName}</LimitedText>
        </div>
        {preview
          ? <StatusBadge tone="info">{previewLabel || t('tiers.preview')}</StatusBadge>
          : <StatusBadge tone={hasAccess ? 'success' : 'neutral'}>{accessLabel}</StatusBadge>}
      </div>
      <div className="tier-price"><strong><Money value={tier.price} currency={priceCurrency} /></strong></div>
      <p className="muted wrap-anywhere">{baseLabel || t('ux.baseMYR')} · {selectedCurrencyLabel || t('ux.selectedCurrency')} {priceCurrency}</p>
      <p className="muted wrap-anywhere">{benefitsLabel}</p>
      <p className="tier-benefits clamp-three" title={benefitsTitle}>{tier.benefits}</p>
      {!preview && (onTip
        ? <button type="button" className="btn ghost" onClick={() => onTip(tier)}>{tipLabel || t('links.tips')}</button>
        : tipTo && <Link className="btn ghost" to={tipTo}>{tipLabel || t('links.tips')}</Link>)}
      {!preview && canSubscribe && (
        <div className="tier-actions">
          {!hideCurrency && (
            <Field
              as="select"
              label={currencyLabel}
              value={currency}
              onChange={(event) => onCurrencyChange(event.target.value)}
            >
              {currencies.map((option) => <option key={option} value={option}>{option}</option>)}
            </Field>
          )}
          <button type="button" className="block" disabled={busy} onClick={onSubscribe}>
            {busy ? '…' : subscribeLabel}
          </button>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
        </div>
      )}
    </article>
  );
}

export function ReceiptCard({ title, rows = [], tone = 'success', status, charge, footer }) {
  const badgeLabel = status !== undefined ? status : rows[0]?.value;
  const shownRows = status !== undefined ? rows : rows.slice(1);
  return (
    <section className={`card receipt-card ${tone}`}>
      <div className="receipt-head">
        <LimitedText as="h2">{title}</LimitedText>
        <StatusBadge tone={tone}>{badgeLabel}</StatusBadge>
      </div>
      {charge && <FeeBreakdown charge={charge} compact />}
      <dl className="receipt-grid">
        {shownRows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="receipt-footer wrap-anywhere">{footer}</div>}
    </section>
  );
}

export function StatePage({ eyebrow, title, description, actionLabel, actionTo = '/', children }) {
  return (
    <section className="card narrow state-page">
      <div className="state-mark" aria-hidden="true">ACG</div>
      {eyebrow && <p className="eyebrow wrap-anywhere">{eyebrow}</p>}
      <LimitedText as="h1">{title}</LimitedText>
      <p className="muted wrap-anywhere">{description}</p>
      {children}
      {actionLabel && <Link className="btn block" to={actionTo}>{actionLabel}</Link>}
    </section>
  );
}
