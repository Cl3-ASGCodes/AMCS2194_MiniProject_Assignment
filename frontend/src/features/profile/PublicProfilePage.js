import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { creators, engagement, items, subscriptions, tiers, users } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import LocalizedMoney from '../../components/LocalizedMoney';
import MediaFrame from '../../components/MediaFrame';
import PageState from '../../components/PageState';
import { useToast } from '../../components/Toast';
import { Avatar, InlineAlert, ItemCard, LimitedText, PageHeader, PostCard, ReceiptCard, Shelf, StatePage, StatusBadge, StatusLine, Tabs, TierCard, itemTypeLabel } from '../../components/ui';
import SubscribeDialog from '../marketplace/SubscribeDialog';
import TipModal from '../marketplace/TipModal';
import ProfileEditPanel from './ProfileEditPanel';
import ReportForm from '../moderation/ReportForm';
import ReportLink from '../moderation/ReportLink';
import { MyContentPanel, buildMyTabs, useMyContentCounts } from '../creator/MyContentTabs';
import useAsyncSections from '../../hooks/useAsyncSections';

const isNotFound = (err) => errorCode(err) === 'NOT_FOUND' || err?.response?.status === 404;

export default function PublicProfilePage({ self = false }) {
  const params = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const username = self ? user?.username || '' : params.username;
  const { notify } = useToast();
  const [tab, setTab] = useState('posts');
  const [missing, setMissing] = useState(false);
  const [profileId, setProfileId] = useState(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followState, setFollowState] = useState({ following: false, followerCount: 0 });
  const [subBusyId, setSubBusyId] = useState(null);
  const [subMsg, setSubMsg] = useState('');
  const [subError, setSubError] = useState('');
  const [subErrors, setSubErrors] = useState({});
  const { currency: subCurrency, setCurrency: setSubCurrency } = useCurrency();
  const [subReceipt, setSubReceipt] = useState(null);
  const [pendingTier, setPendingTier] = useState(null);

  const loaders = useMemo(() => ({
    profile: async (params, { signal }) => {
      if (params.self && !params.username) return { data: user };
      try {
        return await users.getByUsername(params.username, { signal });
      } catch (err) {
        if (isNotFound(err)) setMissing(true);
        throw err;
      }
    },
    access: (params, { signal }) => (params.profileId
      ? creators.access(params.profileId, { signal })
      : Promise.resolve({ data: null })),
    posts: (params, { signal }) => (params.profileId
      ? creators.posts(params.profileId, { limit: 20 }, { signal })
      : Promise.resolve({ data: [] })),
    tiers: (params, { signal }) => (params.profileId
      ? tiers.list({ creator_id: params.profileId }, { signal })
      : Promise.resolve({ data: [] })),
    items: (params, { signal }) => (params.profileId
      ? items.list({ creator_id: params.profileId }, { signal })
      : Promise.resolve({ data: [] })),
  }), [self, user]);

  const { sections, retry } = useAsyncSections(loaders, {
    profile: { username, self, userId: user?.id },
    access: { profileId },
    posts: { profileId },
    tiers: { profileId },
    items: { profileId },
  });
  const profile = sections.profile.data;
  const access = sections.access.data;

  useEffect(() => {
    setMissing(false); setTab('posts'); setSubMsg(''); setSubError(''); setSubErrors({});
    setSubReceipt(null); setPendingTier(null);
  }, [username, self]);
  useEffect(() => { setProfileId(profile?.id ?? null); }, [profile?.id]);
  useEffect(() => {
    if (access) setFollowState({ following: Boolean(access.following), followerCount: Number(access.followerCount || 0) });
  }, [access]);

  const roleLabel = (value) => t(
    hasRole(value, 'admin') ? 'ux.roleAdmin'
      : hasRole(value, 'moderator') ? 'ux.roleModerator'
        : hasRole(value, 'creator') ? 'ux.roleCreator'
          : 'ux.roleUser',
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
  const profileSaved = () => {
    retry('profile'); retry('posts'); retry('tiers'); retry('items');
    notify(t('saved'));
  };
  const count = (name) => (Array.isArray(sections[name].data) ? sections[name].data.length : 0);
  const rows = (name) => (Array.isArray(sections[name].data) ? sections[name].data : []);
  const coverSource = rows('posts').map((post) => post.mediaUrl).find(Boolean)
    || rows('items').map((item) => item.mediaUrl || item.imageUrl || item.coverUrl || item.artUrl).find(Boolean)
    || '';
  const accessTiers = Array.isArray(access?.tiers) ? access.tiers : [];
  const accessByTier = Object.fromEntries(accessTiers.map((tier) => [tier.id, Boolean(tier.hasAccess)]));
  const canAct = Boolean(user) && user.accountStatus === 'active';
  const isSelf = self || Boolean(user && profile && String(user.id) === String(profile.id));
  const canFollow = canAct && !isSelf && profile?.id;
  const canTip = canAct && !isSelf && Boolean(profile?.id);
  const canSubscribeTier = (tier) => canAct && !isSelf && String(tier.creatorId ?? profile?.id) !== String(user?.id);
  const { counts: myCounts, loaded: myCountsLoaded, refresh: refreshMyCounts } = useMyContentCounts(user?.id, Boolean(user));
  const myTabs = isSelf ? buildMyTabs(t, myCounts) : [];
  const isMyTab = myTabs.some((entry) => entry.value === tab);

  useEffect(() => {
    if (myCountsLoaded && isSelf && tab.startsWith('my') && !myTabs.some((entry) => entry.value === tab)) {
      setTab('posts');
    }
  }, [myCountsLoaded, isSelf, tab, myTabs]);

  const toggleFollow = async () => {
    if (!profile?.id || !canFollow || followBusy) return;
    setFollowBusy(true);
    try {
      if (followState.following) {
        await engagement.unfollow(profile.id);
        setFollowState((prev) => ({ following: false, followerCount: Math.max(0, Number(prev.followerCount || 0) - 1) }));
      } else {
        await engagement.follow(profile.id);
        setFollowState((prev) => ({ following: true, followerCount: Number(prev.followerCount || 0) + 1 }));
      }
      retry('access');
    } catch (err) {
      setSubError(errorMessage(err));
    } finally {
      setFollowBusy(false);
    }
  };

  const requestSubscribe = (tier) => {
    if (!canSubscribeTier(tier)) return;
    setSubMsg(''); setSubError(''); setSubErrors({});
    setPendingTier(tier);
  };

  const confirmSubscribe = async () => {
    const tier = pendingTier;
    if (!tier) return;
    setSubMsg(''); setSubError(''); setSubErrors({}); setSubReceipt(null);
    setSubBusyId(tier.id);
    try {
      const data = await subscriptions.create({ tierId: tier.id, currency: subCurrency });
      const charge = data.data?.charge || null;
      setSubReceipt({ tierName: tier.tierName, charge, ref: charge?.ref || '', currency: subCurrency });
      const successMessage = t('subscriptions.subscribed');
      setSubMsg(successMessage);
      notify(successMessage, 'success');
      setPendingTier(null);
      retry('access');
      retry('posts');
    } catch (err) {
      const code = errorCode(err);
      const message = code === 'PAYMENT_FAILED' ? t('subscriptions.paymentFailed')
        : code === 'SELF_SUBSCRIPTION' ? t('subscriptions.self')
          : errorMessage(err);
      setSubError(message);
      setSubErrors(fieldErrors(err));
      notify(message, 'error');
      setPendingTier(null);
    } finally {
      setSubBusyId(null);
    }
  };

  const creatorName = profile?.displayName || profile?.username || '';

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
            <MediaFrame className="creator-cover" src={coverSource} ratio="hero" aria-hidden="true" />
            <div className="creator-profile-body">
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
              <p className="creator-bio wrap-anywhere">{profile?.bio || t('common.empty')}</p>
              <div className="creator-stat-row">
                <span><strong>{count('posts')}</strong> {t('links.posts')}</span>
                <span><strong>{count('tiers')}</strong> {t('links.tiers')}</span>
                <span><strong>{count('items')}</strong> {t('links.items')}</span>
              </div>
              <StatusLine>
                <StatusBadge tone="success">{roleLabel(profile)}</StatusBadge>
                <StatusBadge tone="neutral">{t('social.followerCount')}: {followState.followerCount}</StatusBadge>
                {profile?.profileSkin && <StatusBadge tone="info">{t('skins.current')}: <LimitedText title={typeof profile.profileSkin === 'string' ? profile.profileSkin : undefined}>{profile.profileSkin}</LimitedText></StatusBadge>}
              </StatusLine>
              <div className="actions creator-hero-actions">
                {isSelf && <ProfileEditPanel onSaved={profileSaved} />}
                {isSelf && <Link className="btn ghost" to="/settings">{t('nav.settings')}</Link>}
                {canFollow && (
                  <button type="button" className={followState.following ? 'ghost' : 'btn'} disabled={followBusy} onClick={toggleFollow}>
                    {followBusy ? t('common.busy') : t(followState.following ? 'social.following' : 'social.follow')}
                  </button>
                )}
                {canTip && (
                  <button type="button" className="btn ghost" onClick={() => setTipOpen(true)}>{t('social.sendTip')}</button>
                )}
                {!isSelf && profile?.id && user && (
                  <Link className="btn ghost" to={`/messages?with=${profile.id}`}>{t('nav.messages', 'Message')}</Link>
                )}
                {!isSelf && profile?.id && user && (
                  <ReportForm targetType="user" targetId={profile.id} reportedUserId={profile.id} variant="modal" />
                )}
              </div>
              {subError && <InlineAlert tone="error">{subError}</InlineAlert>}
              {(subErrors.currency || subErrors.tierId) && <InlineAlert tone="error">{subErrors.currency || subErrors.tierId}</InlineAlert>}
              {subMsg && <InlineAlert tone="success">{subMsg}</InlineAlert>}
            </div>
          </section>
          <Tabs
            label={t('nav.profile')}
            value={tab}
            onChange={setTab}
            tabs={isSelf
              ? [{ value: 'posts', label: t('links.posts') }, ...myTabs]
              : [
                { value: 'posts', label: t('links.posts') },
                { value: 'tiers', label: t('links.tiers') },
                { value: 'items', label: t('links.items') },
              ]}
          />
          {tab === 'posts' && (
            <Shelf
              title={t('social.postsByCreator')}
              actions={profile?.id ? <Link className="link" to={`/posts?authorId=${profile.id}`}>{t('social.viewCreatorFeed')}</Link> : null}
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
                        post={{ ...post, subscribeTo: post.locked ? `/tiers?creatorId=${profile?.id || ''}` : post.subscribeTo }}
                        authorLabel={t('posts.author')}
                        mediaLabel={t('posts.mediaUrl')}
                        viewLabel={t('ux.viewPost')}
                        detailTo={`/posts/${post.id}`}
                        actions={(
                          <ReportLink
                            targetType="feed_post"
                            targetId={post.id}
                            reportedUserId={post.authorId ?? profile?.id}
                            ownerId={post.authorId ?? profile?.id}
                            className="link"
                          />
                        )}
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
                loading={sections.tiers.loading || sections.access.loading}
                error={sections.tiers.error || sections.access.error}
                empty={!count('tiers')}
                emptyText={t('common.empty')}
                onRetry={() => { retry('tiers'); retry('access'); }}
              >
                {() => (
                  <>
                    <div className="tier-grid">
                      {rows('tiers').map((tier) => {
                        const hasAccess = Boolean(accessByTier[tier.id]);
                        return (
                          <TierCard
                            key={tier.id}
                            tier={{ ...tier, tierName: <LimitedText>{tier.tierName}</LimitedText>, benefits: <span className="wrap-anywhere">{tier.benefits}</span> }}
                            cycleLabel={t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}
                            benefitsLabel={t('tiers.benefits')}
                            accessLabel={hasAccess ? t('tiers.hasAccess') : t('tiers.noAccess')}
                            hasAccess={hasAccess}
                            currencyLabel={t('common.currency')}
                            currency={subCurrency}
                            priceNode={<LocalizedMoney value={tier.price} currency={subCurrency} sourceCurrency={tier.currency || 'MYR'} />}
                            onCurrencyChange={setSubCurrency}
                            subscribeLabel={subBusyId === tier.id ? t('common.saving') : t('tiers.subscribe')}
                            onSubscribe={() => requestSubscribe(tier)}
                            busy={subBusyId === tier.id}
                            canSubscribe={canSubscribeTier(tier)}
                            onTip={canTip ? () => setTipOpen(true) : undefined}
                            tipLabel={t('social.sendTip')}
                            hideCurrency
                          />
                        );
                      })}
                    </div>
                    {subReceipt && (
                      <ReceiptCard
                        title={t('subscriptions.subscribed')}
                        tone="success"
                        status={t('ux.statusPaid')}
                        charge={subReceipt.charge}
                        rows={[
                          { label: t('tiers.tierName'), value: subReceipt.tierName },
                          { label: t('checkout.ref'), value: subReceipt.ref || t('common.empty') },
                          { label: t('ux.selectedCurrency'), value: subReceipt.currency },
                        ]}
                      />
                    )}
                  </>
                )}
              </PageState>
            </Shelf>
          )}
          {tab === 'items' && (
            <Shelf title={t('items.title')} actions={<><CurrencySelect value={subCurrency} onChange={setSubCurrency} /><Link className="link" to={`/items?creatorId=${profile?.id}`}>{t('common.view')}</Link></>}>
              <PageState
                loading={sections.items.loading}
                error={sections.items.error}
                empty={!count('items')}
                emptyText={t('common.empty')}
                onRetry={() => retry('items')}
              >
                {() => (
                  <div className="item-grid">
                    {rows('items').map((item) => {
                      const label = itemTypeLabel(t, item.itemType);
                      return (
                        <ItemCard
                          key={item.id}
                          item={{ ...item, itemName: <LimitedText>{item.itemName}</LimitedText>, description: <span className="wrap-anywhere">{item.description}</span> }}
                          badge={label}
                          creatorLabel={t('ux.fromCreator')}
                          priceLabel={t('common.amount')}
                          priceNode={<LocalizedMoney value={item.price} currency={subCurrency} />}
                          buyLabel={t('items.buy')}
                          buyTo={buyTo(item)}
                          canBuy={canAct && !isSelf}
                          typeLabel={label}
                          freeLabel={t('items.free')}
                          artIcon={label.charAt(0).toUpperCase()}
                        />
                      );
                    })}
                  </div>
                )}
              </PageState>
            </Shelf>
          )}
          {isSelf && isMyTab && <MyContentPanel tab={tab} onChanged={refreshMyCounts} />}
          <SubscribeDialog
            open={Boolean(pendingTier)}
            tier={pendingTier}
            currency={subCurrency}
            onCurrencyChange={setSubCurrency}
            busy={Boolean(pendingTier && subBusyId === pendingTier.id)}
            onClose={() => setPendingTier(null)}
            onConfirm={confirmSubscribe}
          />
          <TipModal open={tipOpen} onClose={() => setTipOpen(false)} creatorId={profile?.id} creatorName={creatorName} />
        </>
      )}
    </PageState>
  );
}
