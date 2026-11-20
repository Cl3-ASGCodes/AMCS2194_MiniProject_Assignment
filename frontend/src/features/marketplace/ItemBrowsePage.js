import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ChipFilter, ItemCard, PageHeader } from '../../components/ui';

export default function ItemBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [creatorId, setCreatorId] = useState(searchParams.get('creatorId') || '');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const itemType = searchParams.get('type') || '';

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params = {
      ...(creatorId ? { creator_id: creatorId } : {}),
      ...(itemType ? { item_type: itemType } : {}),
      ...(page > 1 ? { page } : {}),
    };
    try {
      const data = await items.list(params);
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [creatorId, itemType, page]);

  useEffect(() => { load(); }, [load]);

  const canBuy = Boolean(user) && user.accountStatus === 'active';

  const typeLabel = (value) => {
    if (value === 'commission') return t('items.commission');
    if (value === 'skin') return t('items.skin');
    if (value === 'tip') return t('items.tipType');
    if (value === 'other') return t('items.other');
    return value;
  };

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
      <section className="card">
        <div className="filter-grid">
          <Field label={t('items.creatorId')} type="number" value={creatorId} onChange={(e) => changeCreator(e.target.value)} />
        </div>
        <ChipFilter options={typeOptions} value={itemType} onChange={changeType} label={t('items.filterType')} />
      </section>
      <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
        <>
          <div className="item-grid">
            {rows.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                badge={typeLabel(item.itemType)}
                creatorLabel={t('ux.fromCreator')}
                priceLabel={t('common.amount')}
                buyLabel={t('items.buy')}
                buyTo={buyTo(item)}
                canBuy={canBuy}
                typeLabel={typeLabel(item.itemType)}
                 freeLabel={t('items.free')}
                artIcon={typeLabel(item.itemType).charAt(0).toUpperCase()}
              />
            ))}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
    </>
  );
}
