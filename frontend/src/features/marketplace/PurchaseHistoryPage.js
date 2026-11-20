import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { purchases } from '../../api/modules';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { formatDate, Money, PageHeader, ReceiptCard, StatusBadge } from '../../components/ui';

export default function PurchaseHistoryPage() {
  const { t, i18n } = useTranslation();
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

  const statusTone = (value) => {
    if (value === 'paid') return 'success';
    if (value === 'failed') return 'error';
    return 'warning';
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
                tone={statusTone(row.paymentStatus)}
                rows={[
                  { label: t('common.status'), value: <StatusBadge tone={statusTone(row.paymentStatus)}>{statusLabel(row.paymentStatus)}</StatusBadge> },
                  { label: t('purchases.amount'), value: <Money value={row.amount} currency={row.currency || 'MYR'} /> },
                  ...(row.platformFee != null ? [{ label: t('ux.platformFee'), value: <Money value={row.platformFee} currency="MYR" /> }] : []),
                  { label: t('purchases.purchasedAt'), value: formatDate(row.purchasedAt, i18n.language) },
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
