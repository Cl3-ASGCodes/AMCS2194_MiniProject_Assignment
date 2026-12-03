import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import ContentModal from './ContentModal';
import ChapterModal from './ChapterModal';

export default function ContentDashboard() {
  const { user } = useAuth();
  const { t } = useTranslation();
  
  const [contents, setContents] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Modal states
  const [contentModal, setContentModal] = useState({ open: false, data: null });
  const [chapterModal, setChapterModal] = useState({ open: false, contentId: null, contentType: null, chapter: null, nextNum: 1 });

  const fetchMyContent = async () => {
    setLoading(true);
    try {
      // The backend list allows status filter, but to get ONLY my content, we rely on the fact that we are fetching all and filtering client side, 
      // OR we need a creatorId filter in the backend. Assuming we filter client side based on creatorId:
      const res = await api.get('/contents', { params: { limit: 50 } });
      setContents(res.data.data.filter(c => c.creatorId === user.id));
    } catch (err) { alert(errorMessage(err)); } 
    finally { setLoading(false); }
  };

  useEffect(() => { fetchMyContent(); /* eslint-disable-next-line */ }, []);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this content?')) return;
    try { await api.delete(`/contents/${id}`); fetchMyContent(); } catch (err) { alert(errorMessage(err)); }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>{t('content.myHub', 'Creator Hub')}</h1>
        <button onClick={() => setContentModal({ open: true, data: null })}>{t('content.new', '+ New Series/Novel')}</button>
      </div>

      {loading ? <p className="muted">Loading...</p> : contents.length === 0 ? <p className="muted">No content yet.</p> : (
        <div className="dash-list">
          {contents.map(c => (
            <div key={c.id} className="dash-row">
              {c.coverUrl ? <img src={c.coverUrl} alt="" /> : <div className="lib-cover" style={{ width: 60, height: 90 }} />}
              <div className="dash-row-info">
                <h3>{c.title} <span className="pill">{c.status}</span></h3>
                <div className="muted">{c.contentType} · {c.isMature ? 'Mature' : 'Safe'}</div>
                <div className="dash-row-actions" style={{ marginTop: 8 }}>
                  <button className="link" onClick={() => setContentModal({ open: true, data: c })}>{t('edit', 'Edit')}</button>
                  <Link to={`/read/${c.id}`} className="link">{t('view', 'View')}</Link>
                  <button className="link" onClick={() => setChapterModal({ open: true, contentId: c.id, contentType: c.contentType, chapter: null, nextNum: (c.chapterCount || 0) + 1 })}>+ Chapter</button>
                  <button className="link" style={{ color: 'var(--bad)' }} onClick={() => handleDelete(c.id)}>{t('delete', 'Delete')}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {contentModal.open && <ContentModal content={contentModal.data} onClose={() => setContentModal({ open: false, data: null })} onSave={() => { setContentModal({ open: false }); fetchMyContent(); }} />}
      {chapterModal.open && <ChapterModal {...chapterModal} onClose={() => setChapterModal({ open: false })} onSave={() => { setChapterModal({ open: false }); fetchMyContent(); }} />}
    </div>
  );
}