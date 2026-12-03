import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';

export default function ReaderPage() {
  const { contentId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  
  const [toc, setToc] = useState(null); // { content, chapters }
  const [currentChapter, setCurrentChapter] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch TOC on mount
  useEffect(() => {
    api.get(`/contents/${contentId}/read`)
      .then(res => {
        setToc(res.data.data);
        if (res.data.data.chapters.length > 0) {
          navigate(`/read/${contentId}/${res.data.data.chapters[0].chapterNumber}`, { replace: true });
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [contentId, navigate]);

  // Fetch chapter when URL changes
  const { chapterNumber } = useParams();
  useEffect(() => {
    if (!chapterNumber) return;
    setLoading(true);
    api.get(`/contents/${contentId}/chapters/${chapterNumber}`)
      .then(res => setCurrentChapter(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
    window.scrollTo(0, 0); // Scroll to top on new chapter
  }, [contentId, chapterNumber]);

  if (loading && !currentChapter) return <div className="reader-container"><p style={{ padding: 20 }}>Loading...</p></div>;
  if (!toc || !currentChapter) return <div className="reader-container"><p style={{ padding: 20 }}>Chapter not found.</p></div>;

  const isNovel = toc.content.contentType === 'novel';

  return (
    <div className="reader-container">
      <div className="reader-header">
        <div>
          <Link to={`/read/${contentId}`} style={{ color: '#aaa', marginRight: 16 }}>{toc.content.title}</Link>
          <span style={{ fontSize: 14, color: '#888' }}>Ch. {currentChapter.chapterNumber} {currentChapter.title ? `- ${currentChapter.title}` : ''}</span>
        </div>
        <div>
          <select 
            value={chapterNumber} 
            onChange={(e) => navigate(`/read/${contentId}/${e.target.value}`)}
            style={{ background: '#222', color: '#fff', border: '1px solid #444', padding: '6px', borderRadius: '4px' }}
          >
            {toc.chapters.map(ch => (
              <option key={ch.chapterNumber} value={ch.chapterNumber}>Ch. {ch.chapterNumber}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="reader-content">
        {isNovel ? (
          <div className="novel-content">
            {currentChapter.contentBody}
          </div>
        ) : (
          <div className="comic-pages">
            {currentChapter.pages.map(p => (
              <img key={p.pageNumber} src={p.mediaUrl} alt={`Page ${p.pageNumber}`} loading="lazy" />
            ))}
          </div>
        )}
      </div>

      <div className="reader-nav">
        <button disabled={!currentChapter.prev} onClick={() => navigate(`/read/${contentId}/${currentChapter.prev}`)}>
          &larr; {t('prev', 'Previous')}
        </button>
        <button disabled={!currentChapter.next} onClick={() => navigate(`/read/${contentId}/${currentChapter.next}`)}>
          {t('next', 'Next')} &rarr;
        </button>
      </div>
    </div>
  );
}