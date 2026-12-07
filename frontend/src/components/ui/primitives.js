import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../Icon';
import { formatMoney, formatNumber } from './format';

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

export function StatusBadge({ tone = 'neutral', children }) {
  const resolved = ['neutral', 'info', 'success', 'warning', 'error'].includes(tone) ? tone : 'neutral';
  return <span className={`status-badge ui-status-badge ${resolved}`}><LimitedText>{children}</LimitedText></span>;
}

export function Avatar({ name = '', src, size = '' }) {
  const initial = String(name || '?').trim().charAt(0).toUpperCase();
  return src
    ? <img className={`avatar ui-avatar ${size}`.trim()} src={src} loading="lazy" alt="" />
    : <span className={`avatar placeholder ui-avatar ${size}`.trim()} aria-hidden="true">{initial}</span>;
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
  const classes = `author-link ui-author-link ${className}`.trim();
  return destination
    ? <Link className={classes} to={destination} aria-label={`${t('social.viewProfile')}: ${name}`}>{content}</Link>
    : <span className={classes}>{content}</span>;
}

export function EngagementBar({ post = {}, canAct = false, busy = false, liked = false, onLike, onComment, onShare }) {
  const { t, i18n } = useTranslation();
  const number = (value) => formatNumber(value, i18n.language);
  const count = (value) => (value == null ? null : <span className="engagement-count">{number(value)}</span>);
  return (
    <div className="engagement-bar ui-engagement-bar" aria-label={t('social.engagement')}>
      <button
        type="button"
        className={`engagement-button ${liked ? 'active' : ''}`}
        disabled={!canAct || busy || !onLike}
        aria-pressed={liked}
        onClick={() => onLike?.(post)}
      >
        <Icon name="heart" size={16} />
        {liked ? t('social.liked') : t('social.like')}
        {count(post.likeCount)}
      </button>
      <button
        type="button"
        className="engagement-button"
        disabled={!canAct || !onComment}
        onClick={() => onComment?.(post)}
      >
        <Icon name="comment" size={16} />
        {t('social.comment')}
        {count(post.commentCount)}
      </button>
      <button
        type="button"
        className="engagement-button"
        disabled={!canAct || busy || !onShare}
        onClick={() => onShare?.(post)}
      >
        <Icon name="share" size={16} />
        {t('social.repost')}
        {count(post.shareCount)}
      </button>
    </div>
  );
}

export function EmptyState({ text, children, className = '' }) {
  return (
    <div className={`state-block ui-empty-state ${className}`.trim()}>
      <div className="empty-art" aria-hidden="true"><Icon name="sparkles" size={26} /></div>
      <p className="muted wrap-anywhere">{text}</p>
      {children}
    </div>
  );
}

export function InlineAlert({ tone = 'info', children }) {
  const resolved = ['info', 'success', 'warning', 'error'].includes(tone) ? tone : 'info';
  const icon = resolved === 'error' ? 'close' : resolved === 'success' ? 'check' : resolved === 'warning' ? 'bell' : 'sparkles';
  return (
    <div className={`alert ui-alert ${resolved} wrap-anywhere`} role={resolved === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} size={16} />
      {children}
    </div>
  );
}

export function FormNotice({ error, message, tone = 'error' }) {
  return (
    <>
      {error && <InlineAlert tone={tone}>{error}</InlineAlert>}
      {message && <InlineAlert tone="success">{message}</InlineAlert>}
    </>
  );
}

export function MiniBar({ value, max = 100, label, ariaLabel, className = '' }) {
  const numeric = Number(value ?? 0);
  const bounded = Number.isFinite(numeric) ? Math.max(0, Math.min(max, numeric)) : 0;
  const width = max > 0 ? (bounded / max) * 100 : 0;
  return (
    <span className={`ctr-cell ui-mini-bar ${className}`.trim()} role={ariaLabel ? 'img' : undefined} aria-label={ariaLabel}>
      <span className="mini-bar" aria-hidden="true"><span style={{ width: `${width}%` }} /></span>
      <span>{label ?? value}</span>
    </span>
  );
}

export function KpiCard({ label, value, hint, tone = 'neutral', className = '' }) {
  return (
    <article className={`kpi-card ui-kpi-card ${className}`.trim()}>
      <p className="eyebrow wrap-anywhere">{label}</p>
      <strong className="kpi-value wrap-anywhere">{value}</strong>
      {hint && <span className="kpi-hint"><StatusBadge tone={tone}>{hint}</StatusBadge></span>}
    </article>
  );
}
