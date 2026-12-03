import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';

export default function LibraryPage() {
  const { t } = useTranslation();
  const [contents, setContents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/contents', { params: { status: 'published' } })
      .then(res => setContents(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1>{t('nav.library', 'Library')}</h1>
      {loading ? <p className="muted">Loading...</p> : (
        <div className="lib-grid">
          {contents.map(c => (
            <Link to={`/read/${c.id}`} key={c.id} className="lib-card">
              {c.coverUrl ? <img className="lib-cover" src={c.coverUrl} alt={c.title} /> : <div className="lib-cover" />}
              <div className="lib-title">{c.title}</div>
              <div className="lib-meta">{c.contentType} · {c.chapterCount} {t('chapters', 'Chapters')}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}