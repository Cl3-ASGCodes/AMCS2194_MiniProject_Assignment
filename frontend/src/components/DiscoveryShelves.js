import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ads, items, posts, tiers } from '../api/modules';
import MediaFrame from './MediaFrame';
import Skeleton from './Skeleton';
import { InlineAlert, Shelf, StatusBadge } from './ui';
import useAsyncSections from '../hooks/useAsyncSections';

const CAP = 6;

const rowsOf = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.rows)) return value.rows;
  if (Array.isArray(value?.items)) return value.items;
  return [];
};

const firstValue = (row, keys) => keys.map((key) => row?.[key]).find(Boolean);

const titleOf = (value, fallback) => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

function DiscoveryCard({ to, image, imageAlt, label, title, meta, badge, icon = 'image' }) {
  const body = (
    <>
      <MediaFrame className="discovery-media" src={image} alt={imageAlt || title} label={label || title} icon={icon} ratio="feed" />
      <div className="discovery-body">
        {badge && <StatusBadge tone="info">{badge}</StatusBadge>}
        <h3>{title}</h3>
        {meta && <p className="muted clamp-two wrap-anywhere">{meta}</p>}
      </div>
    </>
  );

  return to
    ? <Link className="discovery-card" to={to}>{body}</Link>
    : <article className="discovery-card">{body}</article>;
}

export default function DiscoveryShelves({ showActiveAds = false }) {
  const { t } = useTranslation();
  const loaders = useMemo(() => ({
    posts: (params, options) => posts.list(params, options),
    items: (params, options) => items.list(params, options),
    tiers: (params, options) => tiers.list(params, options),
    ...(showActiveAds ? { ads: (params, options) => ads.listActive(params, options) } : {}),
  }), [showActiveAds]);
  const params = useMemo(() => ({
    posts: { limit: CAP, sort: 'relevance' },
    items: { limit: CAP },
    tiers: { limit: CAP },
    ...(showActiveAds ? { ads: { limit: 4 } } : {}),
  }), [showActiveAds]);
  const { sections, retry } = useAsyncSections(loaders, params);

  const renderSection = (name, title, renderCard, emptyText) => {
    const section = sections[name];
    const rows = rowsOf(section?.data).slice(0, CAP);

    return (
      <Shelf
        key={name}
        title={title}
        actions={section?.error ? <button type="button" className="btn ghost" onClick={() => retry(name)}>{t('common.retry')}</button> : null}
      >
        {section?.loading && rows.length === 0 ? (
          <div className="discovery-grid discovery-row"><Skeleton count={CAP} /></div>
        ) : section?.error ? (
          <InlineAlert tone="error">{section.error}</InlineAlert>
        ) : rows.length === 0 ? (
          <p className="muted">{emptyText}</p>
        ) : (
          <div className="discovery-grid discovery-row">{rows.map(renderCard)}</div>
        )}
      </Shelf>
    );
  };

  return (
    <div className="discovery-shelves">
      {renderSection('posts', t('links.posts'), (post, index) => {
        const title = titleOf(post?.teaser?.title || post?.title || post?.postContent, t('links.posts'));
        const image = firstValue(post, ['mediaUrl', 'imageUrl', 'coverUrl']);
        return (
          <DiscoveryCard
            key={post?.id || `post-${index}`}
            to={post?.id != null ? `/posts/${post.id}` : '/posts'}
            image={image}
            imageAlt={title}
            label={t('links.posts')}
            title={title}
            meta={post?.teaser?.excerpt || post?.postContent}
            icon="feed"
          />
        );
      }, t('common.empty'))}
      {renderSection('items', t('links.items'), (item, index) => (
        <DiscoveryCard
          key={item?.id || `item-${index}`}
          to="/items"
          image={firstValue(item, ['imageUrl', 'coverUrl', 'artUrl'])}
          imageAlt={item?.itemName}
          label={t('links.items')}
          title={titleOf(item?.itemName, t('links.items'))}
          meta={item?.description}
          badge={item?.itemType}
          icon="market"
        />
      ), t('common.empty'))}
      {renderSection('tiers', t('links.tiers'), (tier, index) => (
        <DiscoveryCard
          key={tier?.id || `tier-${index}`}
          to={tier?.creator?.username ? `/tiers?creator=${encodeURIComponent(tier.creator.username)}` : '/tiers'}
          image={firstValue(tier, ['imageUrl', 'coverUrl', 'artUrl'])}
          imageAlt={tier?.tierName}
          label={t('links.tiers')}
          title={titleOf(tier?.tierName, t('links.tiers'))}
          meta={[
            tier?.creator?.displayName || tier?.creator?.username,
            tier?.benefits,
          ].filter(Boolean).join(' · ')}
          icon="sparkles"
        />
      ), t('common.empty'))}
      {showActiveAds && renderSection('ads', t('links.activeAds'), (ad, index) => (
        <DiscoveryCard
          key={ad?.id || `ad-${index}`}
          image={firstValue(ad, ['imageUrl', 'mediaUrl', 'coverUrl'])}
          imageAlt={ad?.adTitle}
          label={t('links.activeAds')}
          title={titleOf(ad?.adTitle, t('links.activeAds'))}
          meta={ad?.adContent}
          icon="chart"
        />
      ), t('common.empty'))}
    </div>
  );
}
