import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import BecomeCreatorPrompt from '../creator/BecomeCreatorPrompt';
import ContentModal from './ContentModal';
import ChapterModal from './ChapterModal';
import { contentGenres, contentTagObjects } from './ContentCard';
import { genreLabel } from './genres';

export default function ContentManagePanel({ onChanged }) {
  const { user } = useAuth();
  const { t } = useTranslation();

  const [contents, setContents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [contentModal, setContentModal] = useState({ open: false, data: null });
  const [chapterModal, setChapterModal] = useState({ open: false, contentId: null, contentType: null, chapter: null, nextNum: 1 });

  const fetchMyContent = async () => {
    setLoading(true);
    try {
      const res = await api.get('/contents', { params: { creatorId: user.id, limit: 50 } });
      setContents(res.data.data.filter((c) => String(c.creatorId) === String(user.id)));
    } catch (err) { alert(errorMessage(err)); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchMyContent(); /* eslint-disable-next-line */ }, []);

  const handleDelete = async (id) => {
    if (!window.confirm(t('content.deleteConfirm', 'Delete this content?'))) return;
    try {
      await api.delete(`/contents/${id}`);
      await fetchMyContent();
      if (onChanged) onChanged();
    } catch (err) { alert(errorMessage(err)); }
  };

  const handleSaved = async () => {
    setContentModal({ open: false, data: null });
    setChapterModal({ open: false, contentId: null, contentType: null, chapter: null, nextNum: 1 });
    await fetchMyContent();
    if (onChanged) onChanged();
  };

  return (
    <div>
      <BecomeCreatorPrompt />
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: 12 }}>
        <button onClick={() => setContentModal({ open: true, data: null })}>{t('content.new', '+ New Series/Novel')}</button>
      </div>

      {loading ? <p className="muted">{t('common.loading', 'Loading...')}</p> : contents.length === 0 ? <p className="muted">{t('content.empty', 'No content yet.')}</p> : (
        <div className="dash-list">
          {contents.map((c) => {
            const genres = contentGenres(c);
            const tags = contentTagObjects(c);
            return (
              <div key={c.id} className="dash-row">
                {c.coverUrl ? <img src={c.coverUrl} alt="" /> : <div className="lib-cover" style={{ width: 60, height: 90 }} />}
                <div className="dash-row-info">
                  <h3>{c.title} <span className="pill">{t(`content.status.${c.status}`, c.status)}</span></h3>
                  <div className="muted">{t(`content.type.${c.contentType}`, c.contentType)} · {c.isMature ? t('content.mature', 'Mature') : t('content.safe', 'Safe')}</div>
                  {genres.length > 0 && (
                    <div className="lib-genres" aria-label={t('content.genresLabel', 'Genres')}>
                      {genres.map((genre) => (
                        <span key={genre.slug} className="lib-genre">{genreLabel(t, genre)}</span>
                      ))}
                    </div>
                  )}
                  {tags.length > 0 && (
                    <div className="lib-tags" aria-label={t('content.tags', 'Tags')}>
                      {tags.slice(0, 5).map((tag) => (
                        <span key={tag.slug} className="lib-tag">#{tag.name}</span>
                      ))}
                      {tags.length > 5 && <span className="lib-tag lib-tag-more">+{tags.length - 5}</span>}
                    </div>
                  )}
                  <div className="dash-row-actions" style={{ marginTop: 8 }}>
                    <button className="link" onClick={() => setContentModal({ open: true, data: c })}>{t('edit', 'Edit')}</button>
                    <Link to={`/read/${c.id}`} className="link">{t('view', 'View')}</Link>
                    <button className="link" onClick={() => setChapterModal({ open: true, contentId: c.id, contentType: c.contentType, chapter: null, nextNum: (c.chapterCount || 0) + 1 })}>{t('content.addChapter', '+ Chapter')}</button>
                    <button className="link" style={{ color: 'var(--bad)' }} onClick={() => handleDelete(c.id)}>{t('delete', 'Delete')}</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {contentModal.open && <ContentModal content={contentModal.data} onClose={() => setContentModal({ open: false, data: null })} onSave={handleSaved} />}
      {chapterModal.open && <ChapterModal {...chapterModal} onClose={() => setChapterModal({ open: false })} onSave={handleSaved} />}
    </div>
  );
}
