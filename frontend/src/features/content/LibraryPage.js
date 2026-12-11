import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import InlineSearchBox from '../../components/InlineSearch';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import Skeleton from '../../components/Skeleton';
import { ChipFilter, EmptyState, PageHeader, Tabs } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import ContentCard from './ContentCard';
import ContentManagePanel from './ContentManagePanel';
import { GENRES, genreLabel } from './genres';

const TYPES = ['comic', 'manga', 'novel', 'other'];
const SKELETONS = Array.from({ length: 8 }, (_, index) => index);

const typeLabel = (t, value) => t(`content.type.${value}`, value.charAt(0).toUpperCase() + value.slice(1));

const parseTags = (value) => [...new Set(String(value || '').split(',').map((s) => s.trim()).filter(Boolean))];

export default function LibraryPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const tab = tabParam === 'mine' || tabParam === 'manage' ? tabParam : 'browse';
  const q = searchParams.get('q') || '';
  const type = TYPES.includes(searchParams.get('type')) ? searchParams.get('type') : '';
  const genre = searchParams.get('genre') || '';
  const selectedTags = useMemo(() => parseTags(searchParams.get('tag')), [searchParams]);
  const page = Math.max(Number(searchParams.get('page')) || 1, 1);

  // Library covers are compact posters, so more of them fit per row.
  const limit = useResponsivePageSize({
    minItemWidth: 160,
    gap: 20,
    itemHeight: 280,
    minRows: 2,
    maxRows: 5,
    min: 8,
    max: 48,
  });

  const [query, setQuery] = useState(q);

  useEffect(() => { setQuery(q); }, [q]);

  // Genre/tag filter options with usage counts. Falls back to the canonical
  // genre list (and tags already in the URL) when facets are unavailable.
  const [facets, setFacets] = useState(null);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(api.get('/contents/facets'))
      .then((response) => { if (!cancelled) setFacets(response?.data?.data || null); })
      .catch(() => { if (!cancelled) setFacets(null); });
    return () => { cancelled = true; };
  }, []);

  const genreOptions = useMemo(() => {
    const fromFacets = (facets?.genres || []).filter((g) => g.count > 0);
    const base = fromFacets.length ? fromFacets : GENRES;
    const merged = new Map(base.map((g) => [g.slug, g]));
    if (genre && !merged.has(genre)) {
      const canonical = GENRES.find((g) => g.slug === genre);
      merged.set(genre, canonical || { slug: genre, name: genre });
    }
    return [...merged.values()];
  }, [facets, genre]);

  const tagOptions = useMemo(() => {
    const merged = new Map((facets?.tags || []).map((tag) => [tag.slug, tag]));
    selectedTags.forEach((slug) => {
      if (!merged.has(slug)) merged.set(slug, { slug, name: slug });
    });
    return [...merged.values()];
  }, [facets, selectedTags]);

  const updateParams = (patch, { resetPage = false } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === '' || value == null) next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const loaders = useMemo(() => ({
    items: (params, { signal }) => {
      if (params.skip) {
        return Promise.resolve({ data: [], meta: { page: 1, limit, total: 0 } });
      }
      return api.get(params.url, { params: params.query, signal }).then((response) => response.data);
    },
  }), [limit]);

  const params = useMemo(() => ({
    items: {
      url: tab === 'mine' ? '/contents/library' : '/contents',
      query: {
        ...(q ? { q } : {}),
        ...(type ? { type } : {}),
        ...(genre ? { genre } : {}),
        ...(selectedTags.length ? { tag: selectedTags.join(',') } : {}),
        page,
        limit,
      },
      skip: (tab === 'mine' && !user) || tab === 'manage',
    },
  }), [tab, q, type, genre, selectedTags, page, limit, user]);

  const { sections, retry } = useAsyncSections(loaders, params);
  const section = sections.items;
  const rows = section.data || [];
  const total = Number(section.meta?.total || 0);
  const hasFilters = Boolean(q || type || genre || selectedTags.length);
  const refreshing = section.loading && rows.length > 0;

  const applySearch = () => updateParams({ q: query.trim() }, { resetPage: true });
  const clearSearch = () => {
    setQuery('');
    updateParams({ q: '' }, { resetPage: true });
  };
  const clearFilters = () => {
    setQuery('');
    updateParams({ q: '', type: '', genre: '', tag: '' }, { resetPage: true });
  };
  const toggleTag = (slug) => {
    const next = selectedTags.includes(slug)
      ? selectedTags.filter((s) => s !== slug)
      : [...selectedTags, slug];
    updateParams({ tag: next.join(',') }, { resetPage: true });
  };

  const tabLabel = tab === 'manage'
    ? t('social.myContents', 'My contents')
    : tab === 'mine' ? t('library.mine', 'My library') : t('library.browse', 'Browse');
  const description = tab === 'manage'
    ? t('library.manageDescription', 'Manage your own comics and novels, chapters, and drafts.')
    : tab === 'mine'
      ? t('library.mineDescription', 'Comics and novels from the creators you follow or subscribe to.')
      : t('library.browseDescription', 'Discover comics and novels from creators across the platform.');
  const emptyText = tab === 'mine'
    ? t('library.emptyMine', 'Nothing here yet. Follow or subscribe to a creator to fill your library.')
    : t('library.emptyBrowse', 'No comics or novels matched your filters.');

  return (
    <>
      <PageHeader eyebrow={t('nav.library', 'Library')} title={tabLabel} description={description} />

      <Tabs
        label={t('library.tabs', 'Library sections')}
        value={tab}
        onChange={(value) => updateParams({ tab: value === 'browse' ? '' : value }, { resetPage: true })}
        tabs={[
          { value: 'browse', label: t('library.browse', 'Browse') },
          { value: 'mine', label: t('library.mine', 'My library') },
          ...(user ? [{ value: 'manage', label: t('social.myContents', 'My contents') }] : []),
        ]}
      />

      {tab === 'manage' ? (
        user ? <ContentManagePanel /> : (
          <EmptyState text={t('library.signIn', 'Sign in to see the comics and novels from creators you support.')}>
            <Link className="btn" to="/login">{t('nav.login', 'Sign in')}</Link>
          </EmptyState>
        )
      ) : tab === 'mine' && !user ? (
        <EmptyState text={t('library.signIn', 'Sign in to see the comics and novels from creators you support.')}>
          <Link className="btn" to="/login">{t('nav.login', 'Sign in')}</Link>
        </EmptyState>
      ) : (
        <>
          <section className="card library-filters">
            <InlineSearchBox
              label={t('library.search', 'Search by title…')}
              value={query}
              onChange={setQuery}
              onApply={applySearch}
              onClear={clearSearch}
              disabled={section.loading}
            />
            <ChipFilter
              label={t('content.typeLabel', 'Content type')}
              value={type}
              onChange={(value) => updateParams({ type: value }, { resetPage: true })}
              options={[
                { value: '', label: t('common.all', 'All') },
                ...TYPES.map((value) => ({ value, label: typeLabel(t, value) })),
              ]}
            />
            <ChipFilter
              label={t('content.genreLabel', 'Genre')}
              value={genre}
              onChange={(value) => updateParams({ genre: value }, { resetPage: true })}
              options={[
                { value: '', label: t('common.all', 'All') },
                ...genreOptions.map((g) => ({ value: g.slug, label: genreLabel(t, g) })),
              ]}
            />
            {tagOptions.length > 0 && (
              <div className="chip-row ui-chip-row" role="group" aria-label={t('content.tags', 'Tags')}>
                {tagOptions.map((tag) => (
                  <button
                    key={tag.slug}
                    type="button"
                    className={selectedTags.includes(tag.slug) ? 'chip active' : 'chip'}
                    aria-pressed={selectedTags.includes(tag.slug)}
                    onClick={() => toggleTag(tag.slug)}
                  >
                    #{tag.name}
                  </button>
                ))}
              </div>
            )}
            {hasFilters && (
              <button type="button" className="ghost" onClick={clearFilters}>
                {t('common.reset', 'Reset')}
              </button>
            )}
          </section>

          {section.loading && rows.length === 0 ? (
            <div className="lib-grid" aria-busy="true">
              {SKELETONS.map((index) => (
                <div className="lib-card" key={index}>
                  <Skeleton className="lib-cover-skeleton" />
                  <Skeleton className="lib-line-skeleton" />
                  <Skeleton className="lib-line-skeleton short" />
                </div>
              ))}
            </div>
          ) : section.error ? (
            <PageState error={section.error} onRetry={() => retry('items')} />
          ) : !rows.length ? (
            <EmptyState text={emptyText}>
              {tab === 'mine' ? (
                <button type="button" className="btn" onClick={() => updateParams({ tab: '' }, { resetPage: true })}>
                  {t('library.browse', 'Browse')}
                </button>
              ) : hasFilters ? (
                <button type="button" className="ghost" onClick={clearFilters}>
                  {t('common.reset', 'Reset')}
                </button>
              ) : null}
            </EmptyState>
          ) : (
            <>
              <p className="muted library-count" aria-live="polite">
                {total} {t('library.titles', 'titles')}
                {refreshing ? ` · ${t('common.loading', 'Loading…')}` : ''}
              </p>
              <div className="lib-grid">
                {rows.map((content) => (
                  <ContentCard
                    key={content.id}
                    content={content}
                    onGenreClick={(g) => updateParams({ genre: g.slug }, { resetPage: true })}
                    onTagClick={(tag) => toggleTag(tag.slug)}
                  />
                ))}
              </div>
              <Pagination meta={section.meta} onChange={({ page: nextPage }) => updateParams({ page: nextPage })} />
            </>
          )}
        </>
      )}
    </>
  );
}
