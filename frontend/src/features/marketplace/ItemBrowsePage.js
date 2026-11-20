import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { items } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ItemCard, PageHeader } from '../../components/ui';

export default function ItemBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [creatorId, setCreatorId] = useState('');
  const [itemType, setItemType] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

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

  return (
    <>
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('items.title')}
        description={t('checkout.ownershipNote')}
      />
      <section className="card">
        <div className="filter-grid">
          <Field label={t('items.creatorId')} type="number" value={creatorId} onChange={(e) => { setCreatorId(e.target.value); setPage(1); }} />
          <Field as="select" label={t('items.filterType')} value={itemType} onChange={(e) => { setItemType(e.target.value); setPage(1); }}>
            <option value="">{t('items.allTypes')}</option>
            <option value="commission">{t('items.commission')}</option>
            <option value="skin">{t('items.skin')}</option>
            <option value="tip">{t('items.tipType')}</option>
            <option value="other">{t('items.other')}</option>
          </Field>
        </div>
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
                buyTo={`/checkout/${item.id}`}
                canBuy={canBuy}
              />
            ))}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
    </>
  );
}
