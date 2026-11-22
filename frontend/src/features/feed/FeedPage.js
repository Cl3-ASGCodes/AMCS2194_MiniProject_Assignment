import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { feed } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { LimitedText, PageHeader, PostCard, StatusBadge, Tabs } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import ReportForm from '../moderation/ReportForm';
import CommentModal from './CommentModal';
import useEngagementControls, { EngagementNotice } from './engagement';

const LIMIT = 20;

export default function FeedPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const loaders = useMemo(() => ({
    items: (params, { signal }) => feed.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    items: {
      ...(sort === 'relevance' ? { sort } : {}),
      ...(sort === 'following' && user ? { following: 1 } : {}),
      page,
      limit: LIMIT,
    },
  }), [sort, page, user]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.items;
  const items = section.data || [];
  const engagement = useEngagementControls();

  const changeSort = (next) => {
    if (next === sort) return;
    setSort(next);
    setPage(1);
  };

  const renderItem = (item, index) => {
    if (item?.type === 'post' || item?.post) {
      const post = item.post || item;
      const canReport = !!user && user.id != null && post?.id != null && post.authorId != null
        && String(user.id) !== String(post.authorId) && user.accountStatus === 'active';
      return (
        <PostCard
          key={`post-${post?.id || index}`}
          {...engagement.controls(post)}
          badge={t('feed.postLabel')}
          authorLabel={t('posts.author')}
          mediaLabel={<LimitedText title={post?.mediaUrl}>{t('posts.mediaUrl')}</LimitedText>}
          viewLabel={t('ux.viewPost')}
          detailTo={post?.id != null ? `/posts/${post.id}` : undefined}
          actions={canReport ? <ReportForm targetType="feed_post" targetId={post.id} /> : null}
        />
      );
    }
    if (item?.type === 'ad' || item?.ad) {
      const ad = item.ad || item;
      return (
        <article className="card sponsor-card" key={`ad-${ad?.id || index}`}>
          <div className="status-line">
            <StatusBadge tone="info">{t('feed.adLabel')}</StatusBadge>
            <StatusBadge tone="success">{t('ux.statusActive')}</StatusBadge>
          </div>
          <h2><LimitedText>{ad?.adTitle}</LimitedText></h2>
          {ad?.adContent && (
            <p className="muted clamp-two wrap-anywhere" title={typeof ad.adContent === 'string' ? ad.adContent : undefined}>
              {ad.adContent}
            </p>
          )}
        </article>
      );
    }
    return null;
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('feed.title')}
        description={!user ? t('feed.relevanceHint') : undefined}
        actions={(
          <Tabs
            label={t('feed.title')}
            value={sort}
            onChange={changeSort}
            tabs={[
              { value: 'newest', label: t('feed.sortNewest') },
              { value: 'relevance', label: t('feed.sortRelevant') },
              ...(user ? [{ value: 'following', label: t('social.following') }] : []),
            ]}
          />
        )}
      />
      <EngagementNotice gate={engagement.gate} notice={engagement.notice} />
      <div className="card signin-prompt">
        <span>{user ? t('ux.composer') : t('ux.signInToPost')}</span>
        {user
          ? <Link className="btn" to="/posts">{t('posts.create')}</Link>
          : <Link className="btn" to="/login">{t('nav.login')}</Link>}
      </div>
      <PageState
        loading={section.loading}
        error={section.error}
        empty={!items.length}
        emptyText={t('feed.empty')}
        onRetry={() => retry('items')}
      >
        {() => (
          <>
            <div className="feed-list feed-card">
              {items.map(renderItem)}
            </div>
            <Pagination meta={section.meta} onChange={(next) => setPage(next.page)} />
          </>
        )}
      </PageState>
      <CommentModal
        open={!!engagement.commentPost}
        post={engagement.commentPost}
        onClose={engagement.closeComment}
        canEngage={engagement.gate.canEngage}
        onCreated={engagement.onCommentCreated}
        onDeleted={engagement.onCommentDeleted}
      />
    </>
  );
}
