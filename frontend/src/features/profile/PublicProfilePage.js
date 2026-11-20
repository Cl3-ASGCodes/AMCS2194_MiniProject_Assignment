import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import { items, posts, tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import { Avatar, ItemCard, PageHeader, PostCard, Shelf, StatePage, StatusBadge, Tabs, TierCard } from '../../components/ui';

export default function PublicProfilePage() {
  const { username } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('posts');
  const [content, setContent] = useState({ posts: [], tiers: [], items: [] });

  useEffect(() => {
    let active = true;
    setProfile(null); setMissing(false); setError('');
    api.get(`/users/${encodeURIComponent(username)}`)
      .then((r) => { if (active) setProfile(r.data.data); })
      .catch(() => { if (active) setMissing(true); });
    return () => { active = false; };
  }, [username]);

  useEffect(() => {
    if (!profile) return undefined;
    let active = true;
    Promise.all([
      posts.list({ authorId: profile.id, limit: 20 }).catch(() => ({ data: [] })),
      tiers.list({ creator_id: profile.id }).catch(() => ({ data: [] })),
      items.list({ creator_id: profile.id }).catch(() => ({ data: [] })),
    ]).then(([postData, tierData, itemData]) => {
      if (!active) return;
      setContent({
        posts: postData.data || [],
        tiers: tierData.data || [],
        items: itemData.data || [],
      });
    });
    return () => { active = false; };
  }, [profile]);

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
    <PageState loading={!profile} error={error} empty={false}>
      <section className="card profile-hero creator-strip">
        <div className="profile-head">
          <Avatar name={profile?.displayName || profile?.username} src={profile?.avatarUrl} />
          <div>
            <PageHeader
              eyebrow={t('ux.fromCreator')}
              title={profile?.displayName || profile?.username || ''}
              description={`@${profile?.username || ''} · ${profile?.role || ''}`}
            />
          </div>
        </div>
        <StatusBadge tone="success">{profile?.role}</StatusBadge>
      </section>
      <section className="card">
        <p className="eyebrow">{t('ux.about')}</p>
        <p>{profile?.bio || t('common.empty')}</p>
        <div className="stat-row">
          <span><strong>{content.posts.length}</strong> {t('links.posts')}</span>
          <span><strong>{content.tiers.length}</strong> {t('links.tiers')}</span>
          <span><strong>{content.items.length}</strong> {t('links.items')}</span>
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
        <Shelf title={t('ux.latestPost')}>
          <div className="feed-list">
            {content.posts.length ? content.posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                authorLabel={t('posts.author')}
                mediaLabel={t('posts.mediaUrl')}
                viewLabel={t('ux.viewPost')}
                detailTo={`/posts/${post.id}`}
              />
            )) : <p className="muted">{t('posts.empty')}</p>}
          </div>
        </Shelf>
      )}
      {tab === 'tiers' && (
        <Shelf title={t('tiers.browseTitle')}>
          <div className="tier-grid">
            {content.tiers.length ? content.tiers.map((tier) => (
              <TierCard
                key={tier.id}
                tier={tier}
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
              />
            )) : <p className="muted">{t('common.empty')}</p>}
          </div>
        </Shelf>
      )}
      {tab === 'items' && (
        <Shelf title={t('items.title')}>
          <div className="item-grid">
            {content.items.length ? content.items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                badge={item.itemType}
                creatorLabel={t('ux.fromCreator')}
                priceLabel={t('common.amount')}
                buyLabel={t('items.buy')}
                buyTo={`/checkout/${item.id}`}
                canBuy={Boolean(user) && user.accountStatus === 'active'}
              />
            )) : <p className="muted">{t('common.empty')}</p>}
          </div>
        </Shelf>
      )}
    </PageState>
  );
}
