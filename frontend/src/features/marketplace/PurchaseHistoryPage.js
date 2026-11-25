import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { purchases } from '../../api/modules';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { formatDate, Money, PageHeader, PagedCollection, ReceiptCard, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

export default function PurchaseHistoryPage() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);

  const loaders = useMemo(() => ({
    list: (params, { signal }) => purchases.mine(params, { signal }),
  }), []);
  const params = useMemo(() => ({ list: page > 1 ? { page } : {} }), [page]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;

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
    <PagedCollection
      header={(
        <PageHeader
          eyebrow={t('ux.account')}
          title={t('purchases.title')}
          description={t('checkout.ownershipNote')}
        />
      )}
      state={(
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} emptyText={t('purchases.empty')} onRetry={() => retry('list')}>
          <>
            <div className="card-grid receipt-grid-page">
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
      )}
    />
  );
}
