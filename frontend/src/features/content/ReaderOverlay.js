import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import ReportLink from '../moderation/ReportLink';

const byNumber = (a, b) => a.chapterNumber - b.chapterNumber;

/**
 * AJAX chapter reader rendered as a full-screen overlay.
 *
 * Unlike the standalone ReaderPage this never changes the route: the TOC and
 * every chapter are fetched in place, so opening/closing the reader keeps the
 * parent page (and its scroll position) untouched.
 */
export default function ReaderOverlay({ contentId, chapterNumber, onClose }) {
  const { t } = useTranslation();
  const scrollRef = useRef(null);

  const [toc, setToc] = useState(null);
  const [currentNum, setCurrentNum] = useState(
    chapterNumber != null ? Number(chapterNumber) : null
  );
  const [chapter, setChapter] = useState(null);
  const [tocLoading, setTocLoading] = useState(true);
  const [chapterLoading, setChapterLoading] = useState(false);
  const [error, setError] = useState('');

  const [bookmarked, setBookmarked] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [sortOrder, setSortOrder] = useState('asc');
  const [searchTerm, setSearchTerm] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [comments, setComments] = useState([]);

  // Load the table of contents once per content item.
  useEffect(() => {
    const controller = new AbortController();
    setTocLoading(true);
    setError('');

    api.get(`/contents/${contentId}/read`, { signal: controller.signal })
      .then((res) => {
        const data = res.data.data;
        const chapters = [...(data.chapters || [])].sort(byNumber);
        setToc(data);
        setCurrentNum((prev) => {
          if (prev != null && chapters.some((ch) => ch.chapterNumber === prev)) return prev;
          return chapters.length ? chapters[0].chapterNumber : null;
        });
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setError(errorMessage(err));
      })
      .finally(() => setTocLoading(false));

    return () => controller.abort();
  }, [contentId]);

  // Load the selected chapter in place (AJAX), no navigation.
  useEffect(() => {
    if (currentNum == null) return undefined;
    const controller = new AbortController();
    setChapterLoading(true);
    setError('');

    api.get(`/contents/${contentId}/chapters/${currentNum}`, { signal: controller.signal })
      .then((res) => {
        setChapter(res.data.data);
        setLiked(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setError(errorMessage(err));
      })
      .finally(() => setChapterLoading(false));

    return () => controller.abort();
  }, [contentId, currentNum]);

  // Auto-select the first chapter if none was supplied.
  useEffect(() => {
    if (currentNum == null && toc?.chapters?.length) {
      setCurrentNum([...toc.chapters].sort(byNumber)[0].chapterNumber);
    }
  }, [toc, currentNum]);

  // Esc closes the overlay and body scroll is locked while it is open.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const orderedChapters = useMemo(
    () => [...(toc?.chapters || [])].sort(byNumber),
    [toc]
  );

  const filteredChapters = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = term
      ? orderedChapters.filter((ch) => (
        String(ch.chapterNumber).includes(term)
        || (ch.title && ch.title.toLowerCase().includes(term))
      ))
      : orderedChapters;
    return sortOrder === 'asc' ? list : [...list].reverse();
  }, [orderedChapters, searchTerm, sortOrder]);

  const currentIndex = orderedChapters.findIndex((ch) => ch.chapterNumber === currentNum);
  const prevChapter = currentIndex > 0 ? orderedChapters[currentIndex - 1] : null;
  const nextChapter = currentIndex >= 0 && currentIndex < orderedChapters.length - 1
    ? orderedChapters[currentIndex + 1]
    : null;

  const goToChapter = useCallback((num) => {
    if (num == null) return;
    setCurrentNum(Number(num));
  }, []);

  const handlePostComment = (event) => {
    event.preventDefault();
    if (!commentInput.trim()) return;
    setComments((prev) => [
      { id: Date.now(), author: t('reader.you', 'You'), text: commentInput.trim(), time: t('reader.justNow', 'Just now') },
      ...prev,
    ]);
    setCommentInput('');
  };

  const isNovel = toc?.content?.contentType === 'novel';
  const title = toc?.content?.title || t('artwork.title', 'Reader');
  const subtitle = chapter
    ? `${t('reader.chapterShort', 'Ch.')} ${chapter.chapterNumber}${chapter.title ? ` - ${chapter.title}` : ''}`
    : '';

  return createPortal(
    <div
      className="reader-overlay-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.82)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="reader-overlay-panel"
        style={{
          width: '100%',
          maxWidth: '1040px',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#09090b',
          color: '#f4f4f5',
          borderRadius: '12px',
          border: '1px solid #27272a',
          overflow: 'hidden',
          boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        }}
      >
        {/* Top bar */}
        <div
          className="reader-overlay-topbar"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: '#18181b',
            borderBottom: '1px solid #27272a',
          }}
        >
          <div className="reader-overlay-topbar-main" style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <button
              type="button"
              className="btn ghost"
              onClick={onClose}
              style={{ padding: '6px 12px', fontSize: '13px' }}
              aria-label={t('common.close', 'Close')}
            >
              ✕ {t('common.close', 'Close')}
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
              <div style={{ fontSize: '12px', color: '#a1a1aa' }}>{subtitle}</div>
            </div>
          </div>

          <div className="reader-overlay-controls" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn ghost"
              onClick={() => setBookmarked((value) => !value)}
              style={{ padding: '6px 12px', fontSize: '13px', color: bookmarked ? '#f59e0b' : 'inherit' }}
            >
              {bookmarked ? `🔖 ${t('reader.bookmarked', 'Bookmarked')}` : `📑 ${t('reader.bookmark', 'Bookmark')}`}
            </button>

            <input
              className="reader-overlay-search"
              type="search"
              placeholder={t('reader.searchChapters', 'Search chapters…')}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              style={{
                background: '#27272a', color: '#fff', border: '1px solid #3f3f46',
                padding: '6px 10px', borderRadius: '4px', fontSize: '13px', maxWidth: '170px',
              }}
            />

            <select
              className="reader-overlay-select"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '6px', borderRadius: '4px', fontSize: '13px' }}
            >
              <option value="asc">{t('reader.oldestFirst', 'Oldest first')}</option>
              <option value="desc">{t('reader.newestFirst', 'Newest first')}</option>
            </select>

            <select
              className="reader-overlay-select"
              value={currentNum ?? ''}
              onChange={(event) => goToChapter(event.target.value)}
              style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '6px', borderRadius: '4px', fontSize: '13px', maxWidth: '220px' }}
              aria-label={t('reader.jumpToChapter', 'Jump to chapter')}
            >
              {filteredChapters.map((ch) => (
                <option key={ch.chapterNumber} value={ch.chapterNumber}>
                  {t('reader.chapterShort', 'Ch.')} {ch.chapterNumber}{ch.title ? ` - ${ch.title}` : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn"
              disabled={!nextChapter}
              onClick={() => nextChapter && goToChapter(nextChapter.chapterNumber)}
              style={{ padding: '6px 12px', fontSize: '13px' }}
            >
              {t('common.next', 'Next')} &rarr;
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto' }}>
          <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px 16px 40px' }}>
            {tocLoading && !toc ? (
              <p className="muted" style={{ textAlign: 'center', padding: '40px 0' }}>{t('loading', 'Loading…')}</p>
            ) : !toc || !toc.chapters?.length ? (
              <p className="muted" style={{ textAlign: 'center', padding: '40px 0' }}>
                {t('reader.noChapters', 'No chapters available yet.')}
              </p>
            ) : (
              <>
                {error && <p className="err" style={{ textAlign: 'center' }}>{error}</p>}

                {chapterLoading && !chapter ? (
                  <p className="muted" style={{ textAlign: 'center', padding: '40px 0' }}>{t('loading', 'Loading…')}</p>
                ) : chapter ? (
                  <div
                    className="reader-content"
                    style={{
                      display: 'flex',
                      justifyContent: 'center',
                      background: '#0f0f11',
                      padding: '24px 0',
                      borderRadius: '8px',
                      border: '1px solid #27272a',
                    }}
                  >
                    {chapter.pages && chapter.pages.length > 0 ? (
                      <div
                        className="comic-pages"
                        style={{ width: '800px', maxWidth: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}
                      >
                        {chapter.pages.map((page) => (
                          <img
                            key={page.pageNumber}
                            src={page.mediaUrl}
                            alt={t('reader.pageAlt', `Page ${page.pageNumber}`, { number: page.pageNumber })}
                            loading="lazy"
                            style={{ width: '100%', height: 'auto', display: 'block' }}
                          />
                        ))}
                      </div>
                    ) : isNovel ? (
                      <div
                        className="novel-content"
                        style={{ maxWidth: '750px', padding: '0 24px', lineHeight: 1.8, fontSize: '18px', color: '#f4f4f5', whiteSpace: 'pre-wrap' }}
                      >
                        {chapter.contentBody || t('reader.emptyChapter', 'This chapter has no text yet.')}
                      </div>
                    ) : chapter.mediaUrl ? (
                      <div
                        className="comic-pages"
                        style={{ width: '800px', maxWidth: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}
                      >
                        <img src={chapter.mediaUrl} alt={t('reader.comicChapterAlt', 'Comic chapter')} style={{ width: '100%', maxWidth: '800px', height: 'auto', display: 'block' }} />
                      </div>
                    ) : (
                      <p className="muted">{t('reader.emptyChapter', 'This chapter has no pages yet.')}</p>
                    )}
                  </div>
                ) : null}

                {/* Engagement */}
                <div
                  style={{
                    display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '16px',
                    margin: '24px 0', padding: '16px', background: '#18181b',
                    borderRadius: '8px', border: '1px solid #27272a',
                  }}
                >
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setLiked((value) => !value);
                      setLikesCount((count) => (liked ? count - 1 : count + 1));
                    }}
                    style={{ borderColor: liked ? '#ef4444' : '#3f3f46', color: liked ? '#ef4444' : 'inherit' }}
                  >
                    ❤️ {t('reader.like', 'Like')} ({likesCount})
                  </button>
                  {toc?.content?.creator?.username && (
                    <a className="btn ghost" href={`/u/${encodeURIComponent(toc.content.creator.username)}`}>
                      {toc.content.creator.displayName || toc.content.creator.username}
                    </a>
                  )}
                  <ReportLink
                    targetType="content"
                    targetId={toc?.content?.id ?? contentId}
                    reportedUser={toc?.content?.creator?.username}
                    reportedUserId={toc?.content?.creatorId ?? toc?.content?.creator?.id}
                    ownerId={toc?.content?.creator?.id ?? toc?.content?.creatorId}
                  />
                </div>

                {/* Prev / next */}
                <div style={{ display: 'flex', justifyContent: 'space-between', margin: '24px 0' }}>
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={!prevChapter}
                    onClick={() => prevChapter && goToChapter(prevChapter.chapterNumber)}
                  >
                    &larr; {t('prev', 'Previous Chapter')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!nextChapter}
                    onClick={() => nextChapter && goToChapter(nextChapter.chapterNumber)}
                  >
                    {t('next', 'Next Chapter')} &rarr;
                  </button>
                </div>

                {/* Comments */}
                <section
                  style={{
                    background: '#18181b', padding: '24px', borderRadius: '8px',
                    border: '1px solid #27272a', marginTop: '12px',
                  }}
                >
                  <h3 style={{ marginBottom: '16px', fontSize: '18px' }}>
                    {t('reader.comments', 'Comments')} ({comments.length})
                  </h3>
                  <form onSubmit={handlePostComment} style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                    <input
                      type="text"
                      placeholder={t('reader.writeComment', 'Write a comment…')}
                      value={commentInput}
                      onChange={(event) => setCommentInput(event.target.value)}
                      style={{ flex: 1, background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '10px 14px', borderRadius: '6px' }}
                    />
                    <button type="submit" className="btn">{t('reader.post', 'Post')}</button>
                  </form>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {comments.map((comment) => (
                      <div key={comment.id} style={{ background: '#27272a', padding: '12px 16px', borderRadius: '6px', border: '1px solid #3f3f46' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '13px', color: '#a1a1aa' }}>
                          <strong>{comment.author}</strong>
                          <span>{comment.time}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '14px', color: '#f4f4f5' }}>{comment.text}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
