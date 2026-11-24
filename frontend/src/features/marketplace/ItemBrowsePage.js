import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import Field from '../../components/Field';
import LocalizedMoney from '../../components/LocalizedMoney';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, ItemCard, PageHeader, itemTypeLabel } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

export default function ItemBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [creatorId, setCreatorId] = useState(searchParams.get('creatorId') || '');
  const [page, setPage] = useState(1);
  const { currency, setCurrency } = useCurrency();
  const itemType = searchParams.get('type') || '';

  const loaders = useMemo(() => ({
    list: (params, { signal }) => items.list(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    list: {
      ...(creatorId ? { creator_id: creatorId } : {}),
      ...(itemType ? { item_type: itemType } : {}),
      ...(page > 1 ? { page } : {}),
    },
  }), [creatorId, itemType, page]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;
  const canBuy = Boolean(user) && user.accountStatus === 'active';

  const typeOptions = [
    { value: '', label: t('items.allTypes') },
    { value: 'commission', label: t('items.commission') },
    { value: 'skin', label: t('items.skin') },
    { value: 'tip', label: t('items.tipType') },
    { value: 'other', label: t('items.other') },
  ];

  const changeCreator = (value) => {
    setCreatorId(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('creatorId', value);
    else next.delete('creatorId');
    setSearchParams(next, { replace: true });
  };

  const changeType = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('type', value);
    else next.delete('type');
    setSearchParams(next);
    setPage(1);
  };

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
    <>
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('items.title')}
        description={t('checkout.ownershipNote')}
      />
      <section className="card marketplace-filters">
        <div className="filter-grid">
          <Field label={t('items.creatorId')} type="number" value={creatorId} onChange={(e) => changeCreator(e.target.value)} />
          <CurrencySelect value={currency} onChange={setCurrency} />
        </div>
        <ChipFilter options={typeOptions} value={itemType} onChange={changeType} label={t('items.filterType')} />
      </section>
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
    </>
  );
}
