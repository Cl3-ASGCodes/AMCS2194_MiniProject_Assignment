import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import InlineSearchBox from '../../components/InlineSearch';
import Modal from '../../components/Modal';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import Skeleton from '../../components/Skeleton';
import { AuthorLink, ChipFilter, ConfirmDialog, PageHeader, StatusDialog } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import ArtworkModal from './ArtworkModal';
import { artworkImageSrc, onArtworkImageError } from './artworkPlaceholder';

const SKELETONS = Array.from({ length: 12 }, (_, index) => index);
const SORTS = [
  { value: 'newest', dir: 'desc' },
  { value: 'oldest', dir: 'asc' },
];

const parseTags = (value) => String(value || '')
  .split(',')
  .map((tag) => tag.trim())
  .filter(Boolean);

const sortLabel = (t, value) => t(`artwork.sorting.${value}`, value === 'oldest' ? 'Oldest first' : 'Newest first');

export default function ArtGalleryPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') || '';
  const mine = searchParams.get('mine') === '1' && Boolean(user);
  const tag = searchParams.get('tag') || '';
  const sort = SORTS.some((option) => option.value === searchParams.get('sort'))
    ? searchParams.get('sort')
    : 'newest';
  const page = Math.max(Number(searchParams.get('page')) || 1, 1);

  const limit = useResponsivePageSize({
    minItemWidth: 220,
    gap: 16,
    itemHeight: 330,
    minRows: 2,
    maxRows: 4,
    min: 6,
    max: 36,
  });

  const [query, setQuery] = useState(q);
  const debouncedQuery = useDebouncedValue(query, 300);
  const [knownTags, setKnownTags] = useState([]);

  const [lightbox, setLightbox] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => { setQuery(q); }, [q]);

  const updateParams = (patch, { resetPage = false } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === '' || value == null) next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  // Debounce typing into the URL so each keystroke is not a new request.
  useEffect(() => {
    const next = debouncedQuery.trim();
    if (next === q) return;
    updateParams({ q: next }, { resetPage: true });
  }, [debouncedQuery, q, searchParams, setSearchParams]);

  const loaders = useMemo(() => ({
    artworks: (params, { signal }) => api.get('/artworks', { params, signal }).then((response) => ({
      data: response.data.rows || [],
      meta: response.data.meta || null,
    })),
  }), []);

  const dir = SORTS.find((option) => option.value === sort)?.dir || 'desc';
  const params = useMemo(() => ({
    artworks: {
      page,
      limit,
      sort: 'createdAt',
      dir,
      ...(q ? { q } : {}),
      ...(tag ? { tags: tag } : {}),
      ...(mine ? { creator: user.username || 'self' } : {}),
    },
  }), [page, limit, dir, q, tag, mine, user]);

  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.artworks;
  const rows = section.data || [];
  const total = Number(section.meta?.total || 0);
  const refreshing = section.loading && rows.length > 0;
  const hasFilters = Boolean(q || tag || mine);

  // Keep tag chips stable while a tag filter is active by remembering every tag
  // seen during this visit instead of only the currently filtered rows.
  useEffect(() => {
    if (!rows.length) return;
    setKnownTags((current) => {
      const next = new Set(current);
      let changed = false;
      rows.forEach((art) => {
        parseTags(art.tags).forEach((value) => {
          if (!next.has(value)) {
            next.add(value);
            changed = true;
          }
        });
      });
      return changed ? Array.from(next) : current;
    });
  }, [rows]);

  const tagOptions = useMemo(() => {
    const values = new Set(knownTags);
    if (tag) values.add(tag);
    return [
      { value: '', label: t('artwork.allTags', 'All tags') },
      ...Array.from(values).map((value) => ({ value, label: `#${value}` })),
    ];
  }, [knownTags, tag, t]);

  const applySearch = () => updateParams({ q: query.trim() }, { resetPage: true });
  const clearSearch = () => {
    setQuery('');
    updateParams({ q: '' }, { resetPage: true });
  };
  const resetFilters = () => {
    setQuery('');
    updateParams({ q: '', tag: '', mine: '' }, { resetPage: true });
  };

  const handleCreate = () => {
    setEditingArtwork(null);
    setIsModalOpen(true);
  };

  const handleEdit = (art) => {
    setEditingArtwork(art);
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/artworks/${deleteTarget.id}`);
      setDeleteTarget(null);
      setStatus({ message: t('artwork.deleted', 'Artwork deleted.'), tone: 'success' });
      retry('artworks');
    } catch (err) {
      setDeleteTarget(null);
      setStatus({ message: errorMessage(err), tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const isOwner = (art) => Boolean(user && art.creator && String(user.id) === String(art.creator.id));

  return (
    <>
      <PageHeader
        eyebrow={t('artwork.eyebrow', 'Community')}
        title={t('nav.gallery', 'Art Gallery')}
        description={t('artwork.description', 'Original art from creators across the platform.')}
        actions={user && (
          <button type="button" className="btn" onClick={handleCreate}>{t('artwork.uploadBtn', '+ Upload Artwork')}</button>
        )}
      />

      <section className="card gallery-filters">
        <div className="gallery-toolbar">
          <div className="search-box">
            <InlineSearchBox
              label={t('artwork.search', 'Search artworks…')}
              value={query}
              onChange={setQuery}
              onApply={applySearch}
              onClear={clearSearch}
              disabled={section.loading && !rows.length}
            />
          </div>
          <div className="gallery-field">
            <label htmlFor="gallery-sort">{t('artwork.sort', 'Sort')}</label>
            <select
              id="gallery-sort"
              value={sort}
              onChange={(event) => updateParams({ sort: event.target.value === 'newest' ? '' : event.target.value }, { resetPage: true })}
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>{sortLabel(t, option.value)}</option>
              ))}
            </select>
          </div>
          {user && (
            <button
              type="button"
              className={mine ? 'chip active' : 'chip'}
              aria-pressed={mine}
              onClick={() => updateParams({ mine: mine ? '' : '1' }, { resetPage: true })}
            >
              {t('social.myGallery', 'My Gallery')}
            </button>
          )}
          {hasFilters && (
            <button type="button" className="ghost" onClick={resetFilters}>
              {t('common.reset', 'Reset')}
            </button>
          )}
        </div>

        {tagOptions.length > 1 && (
          <ChipFilter
            label={t('artwork.filterTag', 'Filter by tag')}
            value={tag}
            onChange={(value) => updateParams({ tag: value }, { resetPage: true })}
            options={tagOptions}
          />
        )}
      </section>

      {section.loading && !rows.length ? (
        <div className="art-grid" aria-busy="true">
          {SKELETONS.map((index) => <Skeleton key={index} className="gallery-skeleton" />)}
        </div>
      ) : (
        <PageState
          error={section.error}
          empty={!rows.length}
          emptyText={mine
            ? t('social.myGalleryEmpty', 'No artworks yet.')
            : hasFilters
              ? t('artwork.emptyFiltered', 'No artworks matched your filters.')
              : t('artwork.empty', 'No artworks found.')}
          onRetry={() => retry('artworks')}
        >
          {() => (
            <>
              <p className="muted gallery-count" aria-live="polite">
                {total} {t('artwork.artworks', 'artworks')}
                {refreshing ? ` · ${t('common.loading', 'Loading…')}` : ''}
              </p>
              <div className="art-grid">
                {rows.map((art) => (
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
                      <button
                        type="button"
                        className="gallery-quick-view"
                        onClick={() => setLightbox(art)}
                        aria-label={`${t('artwork.quickViewShort', 'Quick view')}: ${art.title}`}
                        title={`${t('artwork.quickViewShort', 'Quick view')}: ${art.title}`}
                      >
                        {t('artwork.quickViewShort', 'Quick view')}
                      </button>
                    </div>
                    <div className="art-info">
                      <h3 title={art.title}>
                        <Link to={`/artworks/${art.id}`} className="art-title-link">{art.title}</Link>
                      </h3>

                      {parseTags(art.tags).length > 0 && (
                        <div className="art-tags">
                          {parseTags(art.tags).slice(0, 3).map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={value === tag ? 'art-tag-button active' : 'art-tag-button'}
                              onClick={() => updateParams({ tag: value === tag ? '' : value }, { resetPage: true })}
                            >
                              #{value}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="art-author">
                        {art.creator ? (
                          <AuthorLink author={art.creator} authorId={art.creatorId} compact />
                        ) : (
                          <span className="muted">{t('artwork.unknownArtist', 'Unknown artist')}</span>
                        )}
                      </div>

                      {isOwner(art) && (
                        <div className="actions">
                          <button type="button" className="link" onClick={() => handleEdit(art)}>{t('common.edit', 'Edit')}</button>
                          <button type="button" className="link danger-link" onClick={() => setDeleteTarget(art)}>{t('common.delete', 'Delete')}</button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <Pagination meta={section.meta} onChange={({ page: nextPage }) => updateParams({ page: nextPage })} />
            </>
          )}
        </PageState>
      )}

      <Modal
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        title={lightbox?.title || t('artwork.preview', 'Artwork')}
        closeLabel={t('common.close', 'Close')}
        size="wide"
      >
        {lightbox && (
          <div className="art-lightbox">
            <img
              className="art-lightbox-image"
              src={artworkImageSrc(lightbox)}
              alt={lightbox.title}
              onError={(event) => onArtworkImageError(event, lightbox)}
            />
            {lightbox.description && <p className="wrap-anywhere">{lightbox.description}</p>}
            {parseTags(lightbox.tags).length > 0 && (
              <div className="art-tags">
                {parseTags(lightbox.tags).map((value) => <span key={value} className="art-tag">#{value}</span>)}
              </div>
            )}
            <div className="art-lightbox-meta">
              {lightbox.creator ? (
                <AuthorLink author={lightbox.creator} authorId={lightbox.creatorId} compact />
              ) : (
                <span className="muted">{t('artwork.unknownArtist', 'Unknown artist')}</span>
              )}
              <Link className="btn" to={`/artworks/${lightbox.id}`}>{t('artwork.open', 'View artwork')}</Link>
            </div>
          </div>
        )}
      </Modal>

      {isModalOpen && (
        <ArtworkModal
          artwork={editingArtwork}
          onClose={() => setIsModalOpen(false)}
          onSave={() => {
            setIsModalOpen(false);
            retry('artworks');
          }}
        />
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
    </>
  );
}
