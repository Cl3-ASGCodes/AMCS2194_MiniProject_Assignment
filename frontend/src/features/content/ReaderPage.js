import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import ReportLink from '../moderation/ReportLink';

export default function ReaderPage() {
  const { contentId, chapterNumber } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [toc, setToc] = useState(null); // { content, chapters }
  const [currentChapter, setCurrentChapter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bookmarked, setBookmarked] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [sortOrder, setSortOrder] = useState('asc'); // asc | desc
  const [searchTerm, setSearchTerm] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [comments, setComments] = useState([]);

  // Fetch TOC when the content changes (once per content).
  useEffect(() => {
    api.get(`/contents/${contentId}/read`)
      .then(res => setToc(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [contentId]);

  // Only jump to the first chapter when the URL does not already target one.
  // Guarding on `chapterNumber` prevents this from hijacking "Next chapter"
  // navigations and sending the reader back to chapter 1.
  useEffect(() => {
    if (chapterNumber || !toc?.chapters?.length) return;
    const first = [...toc.chapters].sort((a, b) => a.chapterNumber - b.chapterNumber)[0];
    navigate(`/read/${contentId}/${first.chapterNumber}`, { replace: true });
  }, [toc, chapterNumber, contentId, navigate]);

  // Fetch chapter when URL changes
  useEffect(() => {
    if (!chapterNumber) return;
    setLoading(true);
    api.get(`/contents/${contentId}/chapters/${chapterNumber}`)
      .then(res => setCurrentChapter(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
    window.scrollTo(0, 0); // Scroll to top on new chapter
  }, [contentId, chapterNumber]);

  if (loading && !currentChapter) return <div className="reader-container"><p style={{ padding: 20 }}>{t('common.loading', 'Loading...')}</p></div>;
  if (!toc || !currentChapter) return <div className="reader-container"><p style={{ padding: 20 }}>{t('content.chapterNotFound', 'Chapter not found.')}</p></div>;

  const isNovel = toc.content.contentType === 'novel';

  const filteredChapters = (toc.chapters || []).filter(ch => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return String(ch.chapterNumber).includes(term) || (ch.title && ch.title.toLowerCase().includes(term));
  }).sort((a, b) => {
    return sortOrder === 'asc' ? a.chapterNumber - b.chapterNumber : b.chapterNumber - a.chapterNumber;
  });

  // Derive prev/next from the TOC order so navigation keeps working even if a
  // chapter response is missing its `prev`/`next` hint.
  const orderedChapters = [...(toc.chapters || [])].sort((a, b) => a.chapterNumber - b.chapterNumber);
  const currentIndex = orderedChapters.findIndex(ch => String(ch.chapterNumber) === String(chapterNumber));
  const prevNum = currentIndex > 0 ? orderedChapters[currentIndex - 1].chapterNumber : null;
  const nextNum = currentIndex >= 0 && currentIndex < orderedChapters.length - 1
    ? orderedChapters[currentIndex + 1].chapterNumber
    : null;

  const handlePostComment = (e) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    setComments(prev => [{ id: Date.now(), author: t('reader.you', 'You'), text: commentInput.trim(), time: t('reader.justNow', 'Just now') }, ...prev]);
    setCommentInput('');
  };

  return (
    <div className="reader-container" style={{ maxWidth: '1000px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* Top Functional Buttons Bar */}
      <div className="reader-top-nav" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#18181b', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', border: '1px solid #27272a' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <Link to="/" className="btn ghost" style={{ padding: '6px 12px', fontSize: '14px' }}>🏠 {t('nav.home', 'Home')}</Link>
          <button
            type="button"
            className="btn ghost"
            onClick={() => setBookmarked(!bookmarked)}
            style={{ padding: '6px 12px', fontSize: '14px', color: bookmarked ? '#f59e0b' : 'inherit' }}
          >
            {bookmarked ? `🔖 ${t('reader.bookmarked', 'Bookmarked')}` : `📑 ${t('reader.bookmark', 'Bookmark')}`}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder={t('reader.searchChapters', 'Search chapters...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '6px 10px', borderRadius: '4px', fontSize: '13px' }}
          />
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '6px', borderRadius: '4px', fontSize: '13px' }}
          >
            <option value="asc">{t('reader.oldestFirst', 'Oldest first')}</option>
            <option value="desc">{t('reader.newestFirst', 'Newest first')}</option>
          </select>
          <button
            type="button"
            className="btn"
            disabled={!nextNum}
            onClick={() => nextNum && navigate(`/read/${contentId}/${nextNum}`)}
            style={{ padding: '6px 12px', fontSize: '14px' }}
          >
            {t('common.next', 'Next')} &rarr;
          </button>
        </div>
      </div>

      <div className="reader-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <Link to={`/read/${contentId}`} style={{ color: '#3b82f6', fontWeight: 600, marginRight: 16, textDecoration: 'none' }}>{toc.content.title}</Link>
          <span style={{ fontSize: 14, color: '#a1a1aa' }}>{t('reader.chapterShort', 'Ch.')} {currentChapter.chapterNumber} {currentChapter.title ? `- ${currentChapter.title}` : ''}</span>
        </div>
        <div>
          <select
            aria-label={t('reader.jumpToChapter', 'Jump to chapter')}
            value={chapterNumber}
            onChange={(e) => navigate(`/read/${contentId}/${e.target.value}`)}
            style={{ background: '#222', color: '#fff', border: '1px solid #444', padding: '6px', borderRadius: '4px' }}
          >
            {filteredChapters.map(ch => (
              <option key={ch.chapterNumber} value={ch.chapterNumber}>{t('reader.chapterShort', 'Ch.')} {ch.chapterNumber} {ch.title ? `- ${ch.title}` : ''}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="reader-content" style={{ display: 'flex', justifyContent: 'center', background: '#09090b', padding: '24px 0', borderRadius: '8px', border: '1px solid #27272a' }}>
        {currentChapter.pages && currentChapter.pages.length > 0 ? (
          <div className="comic-pages" style={{ width: '800px', maxWidth: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            {currentChapter.pages.map(p => (
              <img key={p.pageNumber} src={p.mediaUrl} alt={t('reader.pageAlt', `Page ${p.pageNumber}`, { number: p.pageNumber })} loading="lazy" style={{ width: '100%', height: 'auto', display: 'block' }} />
            ))}
          </div>
        ) : isNovel ? (
          <div className="novel-content" style={{ maxWidth: '750px', padding: '0 24px', lineHeight: '1.8', fontSize: '18px', color: '#f4f4f5' }}>
            {currentChapter.contentBody}
          </div>
        ) : currentChapter.mediaUrl ? (
          <div className="comic-pages" style={{ width: '800px', maxWidth: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <img src={currentChapter.mediaUrl} alt={t('reader.comicChapterAlt', 'Comic chapter')} style={{ width: '100%', maxWidth: '800px', height: 'auto', display: 'block' }} />
          </div>
        ) : (
          <p className="muted">{t('reader.emptyChapter', 'This chapter has no pages yet.')}</p>
        )}
      </div>

      {/* Under Chapter Engagement Bar */}
      <div className="chapter-engagement" style={{ display: 'flex', justifyContent: 'center', gap: '16px', margin: '24px 0', padding: '16px', background: '#18181b', borderRadius: '8px', border: '1px solid #27272a' }}>
        <button
          type="button"
          className="btn ghost"
          onClick={() => { setLiked(!liked); setLikesCount(c => liked ? c - 1 : c + 1); }}
          style={{ borderColor: liked ? '#ef4444' : '#3f3f46', color: liked ? '#ef4444' : 'inherit' }}
        >
          ❤️ {t('reader.like', 'Like')} ({likesCount})
        </button>
        {toc.content?.creator?.username && (
          <Link className="btn ghost" to={`/u/${encodeURIComponent(toc.content.creator.username)}`}>
            {toc.content.creator.displayName || toc.content.creator.username}
          </Link>
        )}
        <ReportLink
          targetType="content"
          targetId={toc.content?.id ?? contentId}
          reportedUser={toc.content?.creator?.username}
          reportedUserId={toc.content?.creatorId ?? toc.content?.creator?.id}
          ownerId={toc.content?.creator?.id ?? toc.content?.creatorId}
        />
      </div>

      <div className="reader-nav" style={{ display: 'flex', justifyContent: 'space-between', margin: '24px 0' }}>
        <button className="btn ghost" disabled={!prevNum} onClick={() => prevNum && navigate(`/read/${contentId}/${prevNum}`)}>
          &larr; {t('prev', 'Previous Chapter')}
        </button>
        <button className="btn" disabled={!nextNum} onClick={() => nextNum && navigate(`/read/${contentId}/${nextNum}`)}>
          {t('next', 'Next Chapter')} &rarr;
        </button>
      </div>

      {/* Comment Section */}
      <section className="chapter-comments" style={{ background: '#18181b', padding: '24px', borderRadius: '8px', border: '1px solid #27272a', marginTop: '32px' }}>
        <h3 style={{ marginBottom: '16px', fontSize: '18px' }}>{t('reader.comments', 'Comments')} ({comments.length})</h3>
        <form onSubmit={handlePostComment} style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
          <input
            type="text"
            placeholder={t('reader.writeComment', 'Write a comment...')}
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            style={{ flex: 1, background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '10px 14px', borderRadius: '6px' }}
          />
          <button type="submit" className="btn">{t('reader.post', 'Post')}</button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {comments.map(c => (
            <div key={c.id} style={{ background: '#27272a', padding: '12px 16px', borderRadius: '6px', border: '1px solid #3f3f46' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '13px', color: '#a1a1aa' }}>
                <strong>{c.author}</strong>
                <span>{c.time}</span>
              </div>
              <p style={{ margin: 0, fontSize: '14px', color: '#f4f4f5' }}>{c.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
