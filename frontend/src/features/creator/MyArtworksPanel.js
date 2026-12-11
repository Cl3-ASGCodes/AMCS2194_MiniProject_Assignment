import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog, StatusBadge, StatusDialog } from '../../components/ui';
import ArtworkModal from '../artworks/ArtworkModal';
import { artworkImageSrc, onArtworkImageError } from '../artworks/artworkPlaceholder';

const parseTags = (value) => String(value || '')
  .split(',')
  .map((tag) => tag.trim())
  .filter(Boolean);

export default function MyArtworksPanel({ onChanged }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [artworks, setArtworks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState(null);

  const fetchMine = async () => {
    setLoading(true);
    try {
      const res = await api.get('/artworks', { params: { creatorId: user.id, limit: 50 } });
      const payload = res.data || {};
      setArtworks(payload.rows || payload.data || []);
    } catch (err) {
      setStatus({ message: errorMessage(err), tone: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMine(); /* eslint-disable-next-line */ }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/artworks/${deleteTarget.id}`);
      setDeleteTarget(null);
      setStatus({ message: t('artwork.deleted', 'Artwork deleted.'), tone: 'success' });
      await fetchMine();
      if (onChanged) onChanged();
    } catch (err) {
      setDeleteTarget(null);
      setStatus({ message: errorMessage(err), tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleSaved = async () => {
    setIsModalOpen(false);
    setEditingArtwork(null);
    await fetchMine();
    if (onChanged) onChanged();
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button
          type="button"
          className="btn"
          onClick={() => { setEditingArtwork(null); setIsModalOpen(true); }}
        >
          {t('artwork.uploadBtn', '+ Upload Artwork')}
        </button>
      </div>

      {loading ? <p className="muted">{t('common.loading', 'Loading...')}</p> : artworks.length === 0 ? (
        <p className="muted">{t('social.myGalleryEmpty', 'No artworks yet.')}</p>
      ) : (
        <div className="art-grid">
          {artworks.map((art) => (
            <article key={art.id} className="art-card">
              <div className="art-media">
                <Link to={`/artworks/${art.id}`} className="art-image-wrapper">
                  <img
                    src={artworkImageSrc(art)}
                    alt={art.title}
                    loading="lazy"
                    onError={(event) => onArtworkImageError(event, art)}
                  />
                </Link>
              </div>
              <div className="art-info">
                <h3 title={art.title}>
                  <Link to={`/artworks/${art.id}`} className="art-title-link">{art.title}</Link>
                </h3>
                {art.visibility && art.visibility !== 'public' && (
                  <StatusBadge tone="warning">{t(`artwork.${art.visibility}`, art.visibility)}</StatusBadge>
                )}
                {parseTags(art.tags).length > 0 && (
                  <div className="art-tags">
                    {parseTags(art.tags).slice(0, 3).map((value) => (
                      <span key={value} className="art-tag-button">#{value}</span>
                    ))}
                  </div>
                )}
                <div className="actions">
                  <button type="button" className="link" onClick={() => { setEditingArtwork(art); setIsModalOpen(true); }}>
                    {t('common.edit', 'Edit')}
                  </button>
                  <button type="button" className="link danger-link" onClick={() => setDeleteTarget(art)}>
                    {t('common.delete', 'Delete')}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {isModalOpen && (
        <ArtworkModal artwork={editingArtwork} onClose={() => setIsModalOpen(false)} onSave={handleSaved} />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={t('artwork.delete', 'Delete artwork')}
        message={t('artwork.confirmDelete', 'Are you sure you want to delete this artwork?')}
        confirmLabel={t('common.delete', 'Delete')}
        tone="error"
        busy={deleting}
      />

      <StatusDialog
        open={Boolean(status)}
        onClose={() => setStatus(null)}
        title={t('artwork.statusTitle', 'Artwork')}
        message={status?.message || ''}
        tone={status?.tone || 'info'}
      />
    </div>
  );
}
