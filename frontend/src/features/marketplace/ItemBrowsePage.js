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
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { FilterPagedGrid, FilterRail, ItemCard, PageHeader, itemTypeLabel } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

const ITEM_TYPES = ['', 'commission', 'skin', 'tip', 'other'];
const SORTS = [
  { value: 'createdAt', dir: 'desc', label: 'common.sortNewest' },
  { value: 'itemName', dir: 'asc', label: 'common.sortName' },
  { value: 'price', dir: 'asc', label: 'common.sortPrice' },
];

export default function ItemBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const creatorId = searchParams.get('creatorId') || '';
  const itemType = searchParams.get('type') || '';
  const requestedSort = searchParams.get('sort') || 'createdAt';
  const sort = SORTS.some((entry) => entry.value === requestedSort) ? requestedSort : 'createdAt';
  const dir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';
  const [query, setQuery] = useState(q);
  const [page, setPage] = useState(1);
  const { currency, setCurrency } = useCurrency();

  useEffect(() => { setQuery(q); }, [q]);

  const loaders = useMemo(() => ({
    list: (params, { signal }) => items.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    list: {
      ...(creatorId ? { creator_id: creatorId } : {}),
      ...(itemType ? { item_type: itemType } : {}),
      ...(q ? { q } : {}),
      sort,
      dir,
      ...(page > 1 ? { page } : {}),
    },
  }), [creatorId, itemType, q, sort, dir, page]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;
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
    if (creatorId) nextParams.set('creatorId', creatorId);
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
      creatorId: item.creatorId == null ? '' : String(item.creatorId),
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
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} onRetry={() => retry('list')}>
          <>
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
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      )}
    />
  );
}
