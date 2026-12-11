import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorCode, errorMessage } from '../../api/client';
import MediaFrame from '../../components/MediaFrame';
import PageState from '../../components/PageState';
import { AuthorLink, PageHeader, StatePage, StatusBadge, formatDate } from '../../components/ui';
import { contentGenres, contentTagObjects } from './ContentCard';
import { contentPlaceholder } from './contentPlaceholder';
import { genreLabel } from './genres';
import ReportLink from '../moderation/ReportLink';
import ReaderOverlay from './ReaderOverlay';

const isNotFound = (err) => errorCode(err) === 'NOT_FOUND' || err?.response?.status === 404;

const byNumber = (a, b) => a.chapterNumber - b.chapterNumber;

export default function ContentDetailPage() {
  const { contentId } = useParams();
  const { t, i18n } = useTranslation();

  const [content, setContent] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [readerChapter, setReaderChapter] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setMissing(false);
    try {
      const { data } = await api.get(`/contents/${contentId}/read`);
      const payload = data.data || {};
      setContent(payload.content || null);
      setChapters([...(payload.chapters || [])].sort(byNumber));
    } catch (err) {
      if (isNotFound(err)) setMissing(true);
      else setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [contentId]);

  useEffect(() => {
    load();
  }, [load]);

  const tags = useMemo(() => contentTagObjects(content || {}), [content]);
  const genres = useMemo(() => contentGenres(content || {}), [content]);
  const firstChapter = chapters[0] || null;

  const typeLabel = (value) => {
    const type = String(value || 'other').toLowerCase();
    return t(`content.type.${type}`, type.charAt(0).toUpperCase() + type.slice(1));
  };

  if (missing) {
    return (
      <StatePage
        eyebrow={t('nav.library', 'Library')}
        title={t('content.notFound', 'Content not found')}
        description={t('ux.notFoundText')}
        actionLabel={t('library.back', 'Back to library')}
        actionTo="/library"
      />
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={t('nav.library', 'Library')}
        title={loading && !content ? t('content.title', 'Content') : content?.title}
        description={content?.creator?.displayName || content?.creator?.username}
        actions={<Link className="btn ghost" to="/library">{t('library.back', 'Back to library')}</Link>}
      />

      <PageState loading={loading} error={error} onRetry={load}>
        {content && (
          <>
            <section className="card content-detail">
              <div className="content-detail-main">
                <MediaFrame
                  className="content-detail-cover"
                  src={content.coverUrl}
                  fallbackSrc={contentPlaceholder(content)}
                  alt={content.title}
                  ratio="poster"
                />
                <div className="content-detail-info">
                  <div className="content-detail-badges">
                    <StatusBadge tone="info">{typeLabel(content.contentType)}</StatusBadge>
                    {content.isMature && <StatusBadge tone="warning">{t('content.mature', 'Mature')}</StatusBadge>}
                    {content.status && content.status !== 'published' && (
                      <StatusBadge tone={content.status === 'draft' ? 'warning' : 'neutral'}>
                        {t(`content.status.${content.status}`, content.status)}
                      </StatusBadge>
                    )}
                  </div>

                  {content.creator && (
                    <div className="lib-creator">
                      <AuthorLink author={content.creator} authorId={content.creatorId} compact />
                    </div>
                  )}

                  {genres.length > 0 && (
                    <div className="lib-genres content-detail-genres" aria-label={t('content.genresLabel', 'Genres')}>
                      {genres.map((genre) => (
                        <Link
                          key={genre.slug}
                          className="lib-genre lib-genre-link"
                          to={`/library?genre=${encodeURIComponent(genre.slug)}`}
                        >
                          {genreLabel(t, genre)}
                        </Link>
                      ))}
                    </div>
                  )}

                  {tags.length > 0 && (
                    <div className="lib-tags content-detail-tags" aria-label={t('content.tags', 'Tags')}>
                      {tags.map((tag) => (
                        <Link
                          key={tag.slug}
                          className="lib-tag lib-tag-link"
                          to={`/library?tag=${encodeURIComponent(tag.slug)}`}
                        >
                          #{tag.name}
                        </Link>
                      ))}
                    </div>
                  )}

                  <h2 className="content-detail-heading">{t('content.synopsis', 'Synopsis')}</h2>
                  <p className="content-detail-synopsis wrap-anywhere">
                    {content.description || t('common.empty', 'No synopsis available.')}
                  </p>

                  <p className="muted content-detail-meta">
                    {chapters.length} {t('content.chapters', 'chapters')}
                    {content.updatedAt && ` · ${t('content.updated', 'Updated')} ${formatDate(content.updatedAt, i18n.language)}`}
                  </p>

                  <div className="actions content-detail-actions">
                    <button
                      type="button"
                      className="btn"
                      disabled={!firstChapter}
                      onClick={() => firstChapter && setReaderChapter(firstChapter.chapterNumber)}
                    >
                      {t('content.readNow', 'Read now')}
                    </button>
                    <Link className="btn ghost" to={`/read/${content.id}`}>{t('content.openReader', 'Open full reader')}</Link>
                    <ReportLink
                      targetType="content"
                      targetId={content.id}
                      reportedUser={content.creator?.username}
                      reportedUserId={content.creatorId ?? content.creator?.id}
                      ownerId={content.creator?.id ?? content.creatorId}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="card content-chapters">
              <h2>{t('content.chaptersList', 'Chapters')} ({chapters.length})</h2>
              {chapters.length === 0 ? (
                <p className="muted">{t('reader.noChapters', 'No chapters available yet.')}</p>
              ) : (
                <div className="chapter-list">
                  {chapters.map((chapter) => (
                    <button
                      type="button"
                      key={chapter.chapterNumber}
                      className="chapter-row"
                      onClick={() => setReaderChapter(chapter.chapterNumber)}
                    >
                      <span className="chapter-row-main">
                        <strong>Ch. {chapter.chapterNumber}</strong>
                        {chapter.title && <span className="chapter-row-title">{chapter.title}</span>}
                      </span>
                      {chapter.publishedAt && (
                        <span className="muted chapter-row-date">{formatDate(chapter.publishedAt, i18n.language)}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </PageState>

      {readerChapter != null && (
        <ReaderOverlay
          contentId={contentId}
          chapterNumber={readerChapter}
          onClose={() => setReaderChapter(null)}
        />
      )}
    </>
  );
}
