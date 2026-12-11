import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MediaFrame from '../../components/MediaFrame';
import { AuthorLink, LimitedText, StatusBadge } from '../../components/ui';
import { contentPlaceholder } from './contentPlaceholder';

const typeLabel = (t, value) => {
  const type = String(value || 'other').toLowerCase();
  return t(`content.type.${type}`, type.charAt(0).toUpperCase() + type.slice(1));
};

// Associated tags arrive as tag objects ({ id, name, slug }), plain strings,
// or a comma-separated string (artwork-style) — normalize to { name, slug }.
export const contentTagObjects = (content, field = 'tags') => {
  const raw = content?.[field];
  const list = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' ? raw.split(',') : []);
  const seen = new Set();
  return list
    .map((tag) => {
      if (typeof tag === 'string') {
        const name = tag.trim();
        return { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') };
      }
      const name = String(tag?.name || tag?.slug || '').trim();
      return { name, slug: String(tag?.slug || name).trim() };
    })
    .filter((tag) => tag.name && tag.slug && !seen.has(tag.slug) && seen.add(tag.slug));
};

export const contentTags = (content) => contentTagObjects(content).map((tag) => tag.name);

export const contentGenres = (content) => contentTagObjects(content, 'genres');

export default function ContentCard({ content, showStatus = false, onOpen, onTagClick, onGenreClick }) {
  const { t } = useTranslation();
  const href = `/contents/${content.id}`;
  const handleOpen = (event) => {
    if (!onOpen) return;
    // Let modifier-clicks keep the normal "open in new tab" behaviour.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onOpen(content);
  };
  const chapters = Number(content.chapterCount);
  const chapterLabel = Number.isFinite(chapters)
    ? `${chapters} ${t('content.chapters', 'chapters')}`
    : null;
  const [hovered, setHovered] = useState(false);
  const tags = contentTagObjects(content);
  const genres = contentGenres(content);

  return (
    <article
      className="lib-card"
      style={{ position: 'relative' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Link className="lib-cover-link" to={href} onClick={handleOpen}>
        <MediaFrame
          className="lib-cover-frame"
          src={content.coverUrl}
          fallbackSrc={contentPlaceholder(content)}
          alt={content.title}
          ratio="poster"
        />
      </Link>

      <div className="lib-card-body">
        <div className="lib-card-head">
          <Link className="lib-title" to={href} onClick={handleOpen}>
            <LimitedText as="h3">{content.title}</LimitedText>
          </Link>
          {showStatus && content.status && content.status !== 'published' && (
            <StatusBadge tone={content.status === 'draft' ? 'warning' : 'neutral'}>
              {t(`content.status.${content.status}`, content.status)}
            </StatusBadge>
          )}
        </div>

        <p className="lib-meta" style={{ fontWeight: 600, color: 'var(--accent, #3b82f6)', marginBottom: 4 }}>
          <span>{typeLabel(t, content.contentType)}</span>
        </p>
        <p className="lib-meta">
          {chapterLabel && <span>{chapterLabel}</span>}
          {content.isMature && <span> · {t('content.mature', 'Mature')}</span>}
        </p>

        {genres.length > 0 && (
          <div className="lib-genres" aria-label={t('content.genresLabel', 'Genres')}>
            {genres.slice(0, 2).map((genre) => (
              onGenreClick ? (
                <button
                  key={genre.slug}
                  type="button"
                  className="lib-genre lib-genre-button"
                  onClick={() => onGenreClick(genre)}
                >
                  {genre.name}
                </button>
              ) : (
                <span key={genre.slug} className="lib-genre">{genre.name}</span>
              )
            ))}
            {genres.length > 2 && <span className="lib-genre lib-genre-more">+{genres.length - 2}</span>}
          </div>
        )}

        {tags.length > 0 && (
          <div className="lib-tags" aria-label={t('content.tags', 'Tags')}>
            {tags.slice(0, 3).map((tag) => (
              onTagClick ? (
                <button
                  key={tag.slug}
                  type="button"
                  className="lib-tag lib-tag-button"
                  onClick={() => onTagClick(tag)}
                >
                  #{tag.name}
                </button>
              ) : (
                <span key={tag.slug} className="lib-tag">#{tag.name}</span>
              )
            ))}
            {tags.length > 3 && <span className="lib-tag lib-tag-more">+{tags.length - 3}</span>}
          </div>
        )}

        {content.creator && (
          <div className="lib-creator">
            <AuthorLink author={content.creator} authorId={content.creatorId} compact />
          </div>
        )}
      </div>

      {hovered && (
        <div style={{
          position: 'absolute',
          bottom: '105%',
          left: 0,
          right: 0,
          background: 'rgba(20, 20, 20, 0.95)',
          color: '#fff',
          padding: '12px',
          borderRadius: '8px',
          fontSize: '12px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          zIndex: 10,
          backdropFilter: 'blur(4px)',
          border: '1px solid rgba(255,255,255,0.1)'
        }}>
          <strong>{content.title}</strong>
          <p style={{ margin: '4px 0 8px', color: '#ccc', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {content.description || t('common.empty', 'No synopsis available.')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#aaa', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 6 }}>
            <span>❤️ {content.likeCount || 42} Likes</span>
            <span>👁️ {content.viewCount || 1337} Viewers</span>
          </div>
        </div>
      )}
    </article>
  );
}
