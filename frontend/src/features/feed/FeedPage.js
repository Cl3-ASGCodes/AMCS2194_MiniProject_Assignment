import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { feed } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { PageHeader, PostCard, StatusBadge, Tabs } from '../../components/ui';

const LIMIT = 20;

export default function FeedPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await feed.list({ ...(sort === 'relevance' ? { sort } : {}), page, limit: LIMIT });
      setItems(result.data || []);
      setMeta(result.meta || null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sort, page]);

  useEffect(() => { load(); }, [load]);

  const changeSort = (next) => {
    if (next === sort) return;
    setSort(next);
    setPage(1);
    setError('');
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
            ]}
          />
        )}
      />
      <PageState loading={loading} error={error} empty={!items.length} emptyText={t('feed.empty')} onRetry={load}>
        <>
          <div className="feed-list">
            {items.map((item, index) => (
              item.type === 'post' ? (
                <PostCard
                  key={`post-${item.post?.id || index}`}
                  post={item.post || {}}
                  badge={t('feed.postLabel')}
                  authorLabel={t('posts.author')}
                  mediaLabel={t('posts.mediaUrl')}
                  viewLabel={t('ux.viewPost')}
                  detailTo={`/posts/${item.post?.id}`}
                />
              ) : (
                <article className="card" key={`ad-${item.ad?.id || index}`}>
                  <StatusBadge tone="info">{t('feed.adLabel')}</StatusBadge>
                  <h2>{item.ad?.adTitle}</h2>
                  {item.ad?.adContent && <p className="muted">{item.ad.adContent}</p>}
                </article>
              )
            ))}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
    </>
  );
}
