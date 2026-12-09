import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CurrencySelect from '../CurrencySelect';
import Icon from '../Icon';
import MediaFrame from '../MediaFrame';
import { AuthorLink, EngagementBar, InlineAlert, LimitedText, Money, StatusBadge } from './primitives';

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
    <div className={`locked-content ui-locked-content ${className}`.trim()}>
      <div className="locked-teaser" aria-label={t('social.lockedTeaser')}>
        <span className="lock-glyph" aria-hidden="true"><Icon name="lock" size={30} /></span>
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
    <article className="post-card locked-post ui-post-card ui-locked-post">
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
    <article className="post-card ui-post-card">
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
        <MediaFrame
          className="post-media"
          imageClassName="post-media-image"
          src={post.mediaUrl}
          alt={mediaAlt || post.mediaAlt || t('posts.mediaAlt')}
          label={t('posts.mediaAlt')}
          ratio="feed"
        />
      ) : (
        <a className="post-media-link" href={post.mediaUrl} target="_blank" rel="noreferrer">
          <Icon name="external" size={16} />
          <LimitedText title={post.mediaUrl}>{mediaLabel}</LimitedText>
        </a>
      ))}
      {translation !== undefined && translation !== null && (
        <div className="post-translation wrap-anywhere"><Icon name="globe" size={15} />{translation}</div>
      )}
      {(showEngagement || onLike || onComment || onShare) && (
        <div className="ui-post-engagement">
          <EngagementBar
            post={post}
            canAct={canEngage}
            busy={engagementBusy}
            liked={!!post.likedByMe}
            onLike={onLike}
            onComment={onComment}
            onShare={onShare}
          />
        </div>
      )}
      <div className="post-foot">
        {detailTo && <Link to={detailTo}>{viewLabel}</Link>}
        {actions}
      </div>
      {children}
    </article>
  );
}

export function ItemCard({ item, badge, badgeTone = 'neutral', creatorLabel, priceLabel, buyLabel, buyTo, canBuy, typeLabel, freeLabel, artIcon, creator, priceNode }) {
  const type = String(item.itemType || 'other').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'other';
  const isFree = Number(item.price) === 0;
  const descriptionTitle = typeof item.description === 'string' ? item.description : undefined;
  const image = item.mediaUrl || item.imageUrl || item.coverUrl || item.artUrl;
  return (
    <article className="item-card ui-item-card">
      {image ? (
        <MediaFrame className="item-art-media" src={image} alt={item.itemName} label={item.itemName} ratio="poster">
          {badge && <span className="item-art-badge"><StatusBadge tone={badgeTone}>{badge}</StatusBadge></span>}
        </MediaFrame>
      ) : (
        <div className={`item-art type-${type}`}>
          <span><LimitedText>{artIcon || String(item.itemName || '?').trim().charAt(0).toUpperCase()}</LimitedText></span>
          {badge && <StatusBadge tone={badgeTone}>{badge}</StatusBadge>}
        </div>
      )}
      <div className="item-card-body">
        <LimitedText as="h3">{item.itemName}</LimitedText>
        <p className="muted clamp-two wrap-anywhere" title={descriptionTitle}>{item.description}</p>
        <div className="item-card-meta wrap-anywhere">
          <span className="item-creator">{creatorLabel}: <AuthorLink author={creator || item.creator} authorId={item.creatorId} compact /></span>
          <span>{typeLabel || type}</span>
          <strong className={isFree ? 'free-label' : ''}>{isFree && freeLabel ? freeLabel : <>{priceLabel}: {priceNode || <Money value={item.price} currency="MYR" />}</>}</strong>
        </div>
        {canBuy && buyTo && <Link className="btn block" to={buyTo}><Icon name="arrowRight" size={16} /><LimitedText>{buyLabel}</LimitedText></Link>}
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
  currency,
  onCurrencyChange,
  subscribeLabel,
  onSubscribe,
  busy,
  canSubscribe,
  error,
  baseLabel,
  priceNode,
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
    <article className={`tier-card ui-tier-card ${preview ? 'tier-preview' : ''}`.trim()}>
      <div className="tier-head">
        <div>
          <p className="eyebrow wrap-anywhere"><Icon name="sparkles" size={13} />{cycleLabel}</p>
          <LimitedText as="h3">{tier.tierName}</LimitedText>
        </div>
        {preview
          ? <StatusBadge tone="info">{previewLabel || t('tiers.preview')}</StatusBadge>
          : <StatusBadge tone={hasAccess ? 'success' : 'neutral'}>{accessLabel}</StatusBadge>}
      </div>
      {tier.creator && (
        <p className="muted wrap-anywhere tier-creator">
          {t('ux.fromCreator')}: <AuthorLink author={tier.creator} authorId={tier.creator.id} compact />
        </p>
      )}
      <div className="tier-price"><strong>{priceNode || <Money value={tier.price} currency={priceCurrency} />}</strong></div>
      <p className="muted wrap-anywhere">{baseLabel || t('ux.baseAmount')} {priceCurrency} · {selectedCurrencyLabel || t('ux.selectedCurrency')} {currency || priceCurrency}</p>
      <p className="muted wrap-anywhere">{benefitsLabel}</p>
      <p className="tier-benefits clamp-three" title={benefitsTitle}>{tier.benefits}</p>
      {!preview && (onTip
        ? <button type="button" className="btn ghost" onClick={() => onTip(tier)}><Icon name="gift" size={16} />{tipLabel || t('links.tips')}</button>
        : tipTo && <Link className="btn ghost" to={tipTo}><Icon name="gift" size={16} />{tipLabel || t('links.tips')}</Link>)}
      {!preview && canSubscribe && (
        <div className="tier-actions">
          {!hideCurrency && (
            <CurrencySelect
              label={currencyLabel}
              value={currency}
              onChange={onCurrencyChange}
            />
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
