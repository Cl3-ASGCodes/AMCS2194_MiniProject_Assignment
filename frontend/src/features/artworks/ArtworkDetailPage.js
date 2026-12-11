import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorCode, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import { Avatar, PageHeader, StatePage, formatDate } from '../../components/ui';
import ReportLink from '../moderation/ReportLink';
import ArtworkModal from './ArtworkModal';
import { onArtworkImageError } from './artworkPlaceholder';

const isNotFound = (err) => errorCode(err) === 'NOT_FOUND' || err?.response?.status === 404;

export default function ArtworkDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();

  const [artwork, setArtwork] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setMissing(false);
    try {
      const { data } = await api.get(`/artworks/${id}`);
      setArtwork(data.data);
    } catch (err) {
      if (isNotFound(err)) setMissing(true);
      else setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const creator = artwork?.creator || {};
  const creatorName = creator.displayName || creator.username || `#${artwork?.creatorId ?? ''}`;
  const isOwner = Boolean(user && artwork && String(user.id) === String(creator.id ?? artwork.creatorId));
  const tags = artwork?.tags ? artwork.tags.split(',').map((tag) => tag.trim()).filter(Boolean) : [];

  const remove = async () => {
    if (!window.confirm(t('artwork.confirmDelete', 'Are you sure you want to delete this artwork?'))) return;
    setDeleting(true);
    try {
      await api.delete(`/artworks/${id}`);
      navigate('/artworks');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (missing) {
    return (
      <StatePage
        eyebrow={t('common.status')}
        title={t('artwork.notFound', 'Artwork not found')}
        description={t('ux.notFoundText')}
        actionLabel={t('artwork.back', 'Back to gallery')}
        actionTo="/artworks"
      />
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.gallery', 'Art Gallery')}
        title={loading && !artwork ? t('artwork.title', 'Artwork') : artwork?.title}
        description={creator.username ? t('artwork.by', 'by {{name}}', { name: creatorName }) : undefined}
        actions={<Link className="btn ghost" to="/artworks">{t('artwork.back', 'Back to gallery')}</Link>}
      />

      <PageState loading={loading} error={error} onRetry={load}>
        {artwork && (
          <div className="card" style={{ padding: 16, display: 'grid', gap: 16 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
              <img
                src={artwork.mediaUrl}
                alt={artwork.title}
                onError={(event) => onArtworkImageError(event, artwork)}
                style={{
                  maxWidth: '100%',
                  maxHeight: '80vh',
                  width: 'auto',
                  height: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                  borderRadius: '8px',
                }}
              />
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <h2 className="wrap-anywhere">{artwork.title}</h2>
              <div className="art-author" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Avatar name={creatorName} src={creator.avatarUrl} />
                {creator.username ? (
                  <Link to={`/u/${creator.username}`} style={{ color: 'inherit' }}>{creatorName}</Link>
                ) : (
                  <span>{creatorName}</span>
                )}
              </div>
              <p className="muted">
                {artwork.createdAt ? formatDate(artwork.createdAt, i18n.language) : ''}
                {artwork.dateTaken ? ` · ${t('artwork.dateTakenLabel', 'Taken')}: ${formatDate(artwork.dateTaken, i18n.language)}` : ''}
                {artwork.visibility ? ` · ${t(`artwork.${artwork.visibility}`, artwork.visibility)}` : ''}
                {artwork.frameSize ? ` · Frame: ${artwork.frameSize}` : ''}
              </p>
              {tags.length > 0 && (
                <div className="art-tags">
                  {tags.map((tag) => <span key={tag} className="art-tag">#{tag}</span>)}
                </div>
              )}
              <p className="wrap-anywhere">{artwork.description || t('common.empty')}</p>
            </div>

            {isOwner && (
              <div className="form-actions">
                <button type="button" className="ghost" disabled={deleting} onClick={() => setEditing(true)}>
                  {t('edit', 'Edit')}
                </button>
                <button type="button" className="link" style={{ color: 'var(--bad)' }} disabled={deleting} onClick={remove}>
                  {deleting ? t('common.busy') : t('delete', 'Delete')}
                </button>
              </div>
            )}

            {!isOwner && (
              <div className="form-actions">
                <ReportLink
                  targetType="artwork"
                  targetId={artwork.id}
                  reportedUser={creator?.username || artwork.creator?.username}
                  reportedUserId={artwork.creatorId ?? creator.id}
                  ownerId={creator.id ?? artwork.creatorId}
                />
              </div>
            )}
          </div>
        )}
      </PageState>

      {editing && artwork && (
        <ArtworkModal
          artwork={artwork}
          onClose={() => setEditing(false)}
          onSave={() => {
            setEditing(false);
            load();
          }}
        />
      )}
    </div>
  );
}
