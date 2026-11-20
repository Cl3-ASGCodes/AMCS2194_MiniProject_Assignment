import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { purchases } from '../../api/modules';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { PageHeader, ReceiptCard } from '../../components/ui';

export default function PurchaseHistoryPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await purchases.mine(page > 1 ? { page } : {});
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const statusLabel = (value) => {
    if (value === 'paid') return t('purchases.paid');
    if (value === 'failed') return t('purchases.failed');
    return t('ux.statusPending');
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.account')}
        title={t('purchases.title')}
        description={t('checkout.ownershipNote')}
      />
      <PageState loading={loading} error={loadError} empty={!rows.length} emptyText={t('purchases.empty')} onRetry={load}>
        <>
          <div className="card-grid">
            {rows.map((row) => (
              <ReceiptCard
                key={row.id}
                title={`${t('purchases.itemId')}: ${row.itemId}`}
                tone={row.paymentStatus === 'paid' ? 'success' : 'error'}
                rows={[
                  { label: t('common.status'), value: statusLabel(row.paymentStatus) },
                  { label: t('purchases.amount'), value: `${row.amount} ${row.currency || ''}`.trim() },
                  { label: t('purchases.purchasedAt'), value: row.purchasedAt },
                  { label: t('purchases.ref'), value: row.externalGatewayRef || t('common.empty') },
                ]}
              />
            ))}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
    </>
  );
}
