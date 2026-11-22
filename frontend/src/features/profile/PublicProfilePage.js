import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode } from '../../api/client';
import { items, posts, tiers, users } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import { Avatar, ItemCard, LimitedText, PageHeader, PostCard, Shelf, StatePage, StatusBadge, Tabs, TierCard } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const isNotFound = (err) => errorCode(err) === 'NOT_FOUND' || err?.response?.status === 404;

export default function PublicProfilePage() {
  const { username } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [tab, setTab] = useState('posts');
  const [missing, setMissing] = useState(false);
  const [profileId, setProfileId] = useState(null);

  const loaders = useMemo(() => ({
    profile: async (params, { signal }) => {
      try {
        return await users.getByUsername(params.username, { signal });
      } catch (err) {
        if (isNotFound(err)) setMissing(true);
        throw err;
      }
    },
    posts: (params, { signal }) => (params.profileId
      ? posts.list({ authorId: params.profileId, limit: 20 }, { signal })
      : Promise.resolve({ data: [] })),
    tiers: (params, { signal }) => (params.profileId
      ? tiers.list({ creator_id: params.profileId }, { signal })
      : Promise.resolve({ data: [] })),
    items: (params, { signal }) => (params.profileId
      ? items.list({ creator_id: params.profileId }, { signal })
      : Promise.resolve({ data: [] })),
  }), []);

  const { sections, retry } = useAsyncSections(loaders, {
    profile: { username },
    posts: { profileId },
    tiers: { profileId },
    items: { profileId },
  });
  const profile = sections.profile.data;

  useEffect(() => { setMissing(false); setTab('posts'); }, [username]);
  useEffect(() => { setProfileId(profile?.id ?? null); }, [profile?.id]);

  const roleLabel = (value) => t(
    hasRole(value, 'admin') ? 'ux.roleAdmin'
      : hasRole(value, 'moderator') ? 'ux.roleModerator'
        : hasRole(value, 'creator') ? 'ux.roleCreator'
          : 'ux.roleUser',
  );
  const typeLabel = (value) => t(
    value === 'commission' ? 'items.commission'
      : value === 'skin' ? 'items.skin'
        : value === 'tip' ? 'items.tipType'
          : 'items.other',
  );
  const buyTo = (item) => {
    const snapshot = new URLSearchParams({
      name: item.itemName || '',
      price: item.price == null ? '' : String(item.price),
      type: item.itemType || '',
      creatorId: item.creatorId == null ? '' : String(item.creatorId),
    });
    return `/checkout/${item.id}?${snapshot.toString()}`;
  };
  const retryProfile = () => { setMissing(false); retry('profile'); };
  const count = (name) => (Array.isArray(sections[name].data) ? sections[name].data.length : 0);
  const rows = (name) => (Array.isArray(sections[name].data) ? sections[name].data : []);

  if (missing) {
    return (
      <StatePage
        eyebrow={t('common.status')}
        title={t('profile.notFound')}
        description={t('ux.notFoundText')}
        actionLabel={t('ux.goHome')}
        actionTo="/"
      />
    );
  }

  return (
    <PageState loading={sections.profile.loading} error={sections.profile.error} empty={false} onRetry={retryProfile}>
      {() => (
        <>
          <section className="card profile-hero creator-strip">
            <div className="profile-head">
              <Avatar name={profile?.displayName || profile?.username} src={profile?.avatarUrl} />
              <div>
                <PageHeader
                  eyebrow={t('ux.fromCreator')}
                  title={<LimitedText>{profile?.displayName || profile?.username || ''}</LimitedText>}
                  description={<span className="wrap-anywhere">{`@${profile?.username || ''} · ${roleLabel(profile)}`}</span>}
                />
              </div>
            </div>
            <div className="status-line">
              <StatusBadge tone="success">{roleLabel(profile)}</StatusBadge>
              {profile?.profileSkin && <StatusBadge tone="info">{t('skins.current')}: <LimitedText title={typeof profile.profileSkin === 'string' ? profile.profileSkin : undefined}>{profile.profileSkin}</LimitedText></StatusBadge>}
            </div>
          </section>
          <section className="card">
            <p className="eyebrow">{t('ux.about')}</p>
            <p className="wrap-anywhere">{profile?.bio || t('common.empty')}</p>
            <div className="stat-row">
              <span><strong>{count('posts')}</strong> {t('links.posts')}</span>
              <span><strong>{count('tiers')}</strong> {t('links.tiers')}</span>
              <span><strong>{count('items')}</strong> {t('links.items')}</span>
            </div>
          </section>
          <Tabs
            label={t('nav.profile')}
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'posts', label: t('links.posts') },
              { value: 'tiers', label: t('links.tiers') },
              { value: 'items', label: t('links.items') },
            ]}
          />
          {tab === 'posts' && (
            <Shelf
              title={t('ux.latestPost')}
              actions={count('posts') ? <Link className="link" to={`/posts?authorId=${profile?.id}`}>{t('common.view')}</Link> : null}
            >
              <PageState
                loading={sections.posts.loading}
                error={sections.posts.error}
                empty={!count('posts')}
                emptyText={t('posts.empty')}
                onRetry={() => retry('posts')}
              >
                {() => (
                  <div className="feed-list feed-card">
                    {rows('posts').map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        authorLabel={t('posts.author')}
                        mediaLabel={t('posts.mediaUrl')}
                        viewLabel={t('ux.viewPost')}
                        detailTo={`/posts/${post.id}`}
                      />
                    ))}
                  </div>
                )}
              </PageState>
            </Shelf>
          )}
          {tab === 'tiers' && (
            <Shelf title={t('tiers.browseTitle')} actions={<Link className="link" to={`/tiers?creatorId=${profile?.id}`}>{t('common.view')}</Link>}>
              <PageState
                loading={sections.tiers.loading}
                error={sections.tiers.error}
                empty={!count('tiers')}
                emptyText={t('common.empty')}
                onRetry={() => retry('tiers')}
              >
                {() => (
                  <div className="tier-grid">
                    {rows('tiers').map((tier) => (
                      <TierCard
                        key={tier.id}
                        tier={{ ...tier, tierName: <LimitedText>{tier.tierName}</LimitedText>, benefits: <span className="wrap-anywhere">{tier.benefits}</span> }}
                        cycleLabel={t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}
                        benefitsLabel={t('tiers.benefits')}
                        accessLabel={t('tiers.noAccess')}
                        hasAccess={false}
                        currencyLabel={t('common.currency')}
                        currencies={['MYR']}
                        currency="MYR"
                        onCurrencyChange={() => {}}
                        subscribeLabel={t('tiers.subscribe')}
                        onSubscribe={() => {}}
                        canSubscribe={false}
                        tipTo={`/tips?creatorId=${profile?.id}`}
                        tipLabel={t('links.tips')}
                        hideCurrency
                      />
                    ))}
                  </div>
                )}
              </PageState>
            </Shelf>
          )}
          {tab === 'items' && (
            <Shelf title={t('items.title')} actions={<Link className="link" to={`/items?creatorId=${profile?.id}`}>{t('common.view')}</Link>}>
              <PageState
                loading={sections.items.loading}
                error={sections.items.error}
                empty={!count('items')}
                emptyText={t('common.empty')}
                onRetry={() => retry('items')}
              >
                {() => (
                  <div className="item-grid">
                    {rows('items').map((item) => (
                      <ItemCard
                        key={item.id}
                        item={{ ...item, itemName: <LimitedText>{item.itemName}</LimitedText>, description: <span className="wrap-anywhere">{item.description}</span> }}
                        badge={typeLabel(item.itemType)}
                        creatorLabel={t('ux.fromCreator')}
                        priceLabel={t('common.amount')}
                        buyLabel={t('items.buy')}
                        buyTo={buyTo(item)}
                        canBuy={Boolean(user) && user.accountStatus === 'active'}
                        typeLabel={typeLabel(item.itemType)}
                        freeLabel={t('items.free')}
                        artIcon={typeLabel(item.itemType).charAt(0).toUpperCase()}
                      />
                    ))}
                  </div>
                )}
              </PageState>
            </Shelf>
          )}
        </>
      )}
    </PageState>
  );
}
