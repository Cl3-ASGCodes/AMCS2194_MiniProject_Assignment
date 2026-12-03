import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import ArtworkModal from './ArtworkModal';

export default function ArtGalleryPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  
  const [artworks, setArtworks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Filters
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState(null);

  const fetchArtworks = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (search) params.q = search;
      if (tagFilter) params.tags = tagFilter;
      
      const res = await api.get('/artworks', { params });
      setArtworks(res.data.rows);
      setMeta(res.data.meta);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Fetch when filters change
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchArtworks();
    }, 300);
    return () => clearTimeout(delayDebounceFn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, tagFilter, page]);

  const handleDelete = async (id) => {
    if (!window.confirm(t('artwork.confirmDelete', 'Are you sure you want to delete this artwork?'))) return;
    try {
      await api.delete(`/artworks/${id}`);
      fetchArtworks();
    } catch (err) {
      alert(errorMessage(err));
    }
  };

  const handleEdit = (art) => {
    setEditingArtwork(art);
    setIsModalOpen(true);
  };

  const handleCreate = () => {
    setEditingArtwork(null);
    setIsModalOpen(true);
  };

  return (
    <div>
      <div className="gallery-header">
        <h1>{t('nav.gallery', 'Art Gallery')}</h1>
        {user && (
          <button onClick={handleCreate}>{t('artwork.uploadBtn', '+ Upload Artwork')}</button>
        )}
      </div>

      <div className="card gallery-filters" style={{ padding: '12px 16px' }}>
        <div className="search-box">
          <input 
            type="search" 
            placeholder={t('search', 'Search artworks...')} 
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{ width: '100%' }}
          />
        </div>
        <input 
          type="text" 
          placeholder={t('artwork.filterTag', 'Filter by tag...')} 
          value={tagFilter}
          onChange={(e) => { setTagFilter(e.target.value); setPage(1); }}
        />
      </div>

      {error && <p className="err">{error}</p>}

      {loading && artworks.length === 0 ? (
        <p className="muted">{t('loading', 'Loading...')}</p>
      ) : artworks.length === 0 ? (
        <p className="muted">{t('artwork.empty', 'No artworks found.')}</p>
      ) : (
        <div className="art-grid">
          {artworks.map((art) => (
            <div key={art.id} className="art-card">
              <Link to={`/artworks/${art.id}`} className="art-image-wrapper">
                <img src={art.mediaUrl} alt={art.title} loading="lazy" />
              </Link>
              <div className="art-info">
                <h3 title={art.title}>{art.title}</h3>
                
                {/* Tags */}
                {art.tags && (
                  <div className="art-tags">
                    {art.tags.split(',').slice(0, 3).map(t => (
                      <span key={t} className="art-tag">#{t.trim()}</span>
                    ))}
                  </div>
                )}

                <div className="art-author">
                  {art.creator.avatarUrl ? (
                    <img src={art.creator.avatarUrl} alt="" className="avatar" />
                  ) : (
                    <div className="avatar ph">{art.creator.username[0].toUpperCase()}</div>
                  )}
                  <Link to={`/u/${art.creator.username}`} style={{ color: 'inherit' }}>
                    {art.creator.displayName || art.creator.username}
                  </Link>
                </div>

                {/* Owner Controls */}
                {user && user.id === art.creator.id && (
                  <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                    <button className="link" onClick={() => handleEdit(art)}>{t('edit', 'Edit')}</button>
                    <button className="link" style={{ color: 'var(--bad)' }} onClick={() => handleDelete(art.id)}>{t('delete', 'Delete')}</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta && meta.total > meta.limit && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 24 }}>
          <button className="ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>{t('prev', 'Previous')}</button>
          <span style={{ alignSelf: 'center', fontSize: 14 }}>{t('page', 'Page')} {page}</span>
          <button className="ghost" disabled={!meta.hasMore} onClick={() => setPage(p => p + 1)}>{t('next', 'Next')}</button>
        </div>
      )}

      {isModalOpen && (
        <ArtworkModal 
          artwork={editingArtwork} 
          onClose={() => setIsModalOpen(false)} 
          onSave={() => {
            setIsModalOpen(false);
            fetchArtworks();
          }} 
        />
      )}
    </div>
  );
}