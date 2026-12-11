import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import { InlineSearchBox } from '../../components/InlineSearch';
import LocalizedMoney from '../../components/LocalizedMoney';
import PagedState from '../../components/PagedState';
import { FilterPagedGrid, FilterRail, ItemCard, PageHeader, itemTypeLabel, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize, { shellReserve } from '../../hooks/useResponsivePageSize';
import CreatorItemManagePage from './CreatorItemManagePage';

const ITEM_TYPES = ['', 'commission', 'skin', 'tip', 'other'];
const SORTS = [
  { value: 'createdAt', dir: 'desc', label: 'common.sortNewest' },
  { value: 'itemName', dir: 'asc', label: 'common.sortName' },
  { value: 'price', dir: 'asc', label: 'common.sortPrice' },
];

// The card grid lives in the marketplace main column, beside the filter rail
// (220px + --space-5 gap) while the two-column layout is active (>900px, see
// commerce.css). Reserve that width too, or the page size would assume more
// columns than the grid can actually fit.
const MARKETPLACE_RAIL_RESERVE = 244;
const marketplaceHorizontalReserve = (width) => (
  shellReserve(width) + (width > 900 ? MARKETPLACE_RAIL_RESERVE : 0)
);

// Card minimum width mirrors .item-grid in app.css: 210px on desktop, 160px
// at <=768px (single column at <=360px clamps via the min page size).
const itemMinWidth = (width) => (width <= 768 ? 160 : 210);

export default function ItemBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const manage = searchParams.get('manage') === '1';
  if (manage && user) {
    return (
      <>
        <PageHeader
          eyebrow={t('ux.manage')}
          title={t('social.myItems', 'My Items')}
          description={t('checkout.ownershipNote')}
        />
        <CreatorItemManagePage embedded />
      </>
    );
  }
  const creatorParam = (searchParams.get('creator') || searchParams.get('creatorId') || '').replace(/^@+/, '');
  const creatorId = creatorParam === 'self' ? (user?.username || 'self') : creatorParam;
  return <ItemBrowseContent creatorId={String(creatorId)} />;
}

function ItemBrowseContent({ creatorId = '' }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const itemType = searchParams.get('type') || '';
  const requestedSort = searchParams.get('sort') || 'createdAt';
  const sort = SORTS.some((entry) => entry.value === requestedSort) ? requestedSort : 'createdAt';
  const dir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';
  const [query, setQuery] = useState(q);
  const [page, setPage] = useState(1);
  const { currency, setCurrency } = useCurrency();

  // Adaptive page size: columns from the real main-column width (shell +
  // marketplace rail reserved) divided by the CSS card width; rows from the
  // viewport height minus the page header / filters card above the grid,
  // divided by the rendered card height (~180px art + ~180px body).
  const limit = useResponsivePageSize({
    minItemWidth: itemMinWidth,
    gap: 16,
    itemHeight: 360,
    minRows: 2,
    maxRows: 4,
    min: 6,
    max: 36,
    horizontalReserve: marketplaceHorizontalReserve,
    verticalReserve: 420,
  });

  useEffect(() => { setQuery(q); }, [q]);
  useEffect(() => { setPage(1); }, [q, creatorId, itemType, sort, dir]);

  const loaders = useMemo(() => ({
    list: (params, { signal }) => items.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    list: {
      ...(creatorId ? { creator: creatorId } : {}),
      ...(itemType ? { item_type: itemType } : {}),
      ...(q ? { q } : {}),
      sort,
      dir,
      limit,
      ...(page > 1 ? { page } : {}),
    },
  }), [creatorId, itemType, q, sort, dir, page, limit]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);
  const canBuy = Boolean(user) && user.accountStatus === 'active';
  const activeSort = SORTS.find((entry) => entry.value === sort && entry.dir === dir)?.value || 'createdAt';

  const applySearch = () => {
    const next = new URLSearchParams(searchParams);
    const value = query.trim();
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const clearSearch = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setQuery('');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const browseHref = (next = {}) => {
    const nextParams = new URLSearchParams();
    if (q) nextParams.set('q', q);
    if (creatorId) nextParams.set('creator', creatorId);
    const nextType = next.type ?? itemType;
    const nextSort = next.sort ?? sort;
    const nextDir = next.dir ?? dir;
    if (nextType) nextParams.set('type', nextType);
    if (nextSort !== 'createdAt') nextParams.set('sort', nextSort);
    if (nextDir !== 'desc') nextParams.set('dir', nextDir);
    const search = nextParams.toString();
    return `/items${search ? `?${search}` : ''}`;
  };

  const typeLabel = (value) => (value ? t(`items.${value === 'tip' ? 'tipType' : value}`) : t('items.allTypes'));

  const buyTo = (item) => {
    const snapshot = new URLSearchParams({
      name: item.itemName || '',
      price: item.price == null ? '' : String(item.price),
      type: item.itemType || '',
      creator: item.creator?.username || (item.creatorId == null ? '' : String(item.creatorId)),
    });
    return `/checkout/${item.id}?${snapshot.toString()}`;
  };

  return (
    <FilterPagedGrid
      className="marketplace-layout"
      mainClassName="marketplace-main"
      filtersClassName="marketplace-filters"
      header={(
        <PageHeader
          eyebrow={t('ux.discover')}
          title={t('items.title')}
          description={t('checkout.ownershipNote')}
        />
      )}
      rail={(
        <FilterRail
          title={t('items.filterType')}
          groups={[
            {
              key: 'type',
              items: ITEM_TYPES.map((value) => ({
                key: value || 'all',
                label: typeLabel(value),
                to: browseHref({ type: value, sort, dir }),
                active: itemType === value,
              })),
            },
            {
              label: t('common.sort'),
              items: SORTS.map((entry) => ({
                key: entry.value,
                label: t(entry.label),
                to: browseHref({ type: '', sort: entry.value, dir: entry.dir }),
                active: !itemType && activeSort === entry.value,
              })),
            },
          ]}
        />
      )}
      filters={(
        <>
          <InlineSearchBox
            label={t('items.searchPlaceholder')}
            value={query}
            disabled={sections.list.loading}
            onChange={setQuery}
            onApply={applySearch}
            onClear={clearSearch}
          />
          <div className="filter-grid">
            <CurrencySelect value={currency} onChange={setCurrency} />
          </div>
        </>
      )}
      state={(
        <PagedState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')} meta={meta} onPageChange={setPage}>
          <>
            <p className="muted browse-count" aria-live="polite">
              {Number(meta?.total || rows.length)} {t('links.items')}
            </p>
            <div className="item-grid item-browse-grid">
              {rows.map((item) => {
                const label = itemTypeLabel(t, item.itemType);
                return (
                  <ItemCard
                    key={item.id}
                    item={item}
                    badge={label}
                    creatorLabel={t('ux.fromCreator')}
                    priceLabel={t('common.amount')}
                    priceNode={<LocalizedMoney value={item.price} currency={currency} />}
                    buyLabel={t('items.buy')}
                    buyTo={buyTo(item)}
                    canBuy={canBuy}
                    typeLabel={label}
                    freeLabel={t('items.free')}
                    artIcon={label.charAt(0).toUpperCase()}
                  />
                );
              })}
            </div>
          </>
        </PagedState>
      )}
    />
  );
}
