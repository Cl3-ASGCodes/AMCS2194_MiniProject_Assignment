import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { purchases } from '../../api/modules';
import { statusLabel, statusTone } from '../../config/status';
import PagedState from '../../components/PagedState';
import { formatDate, Money, PageHeader, PagedCollection, ReceiptCard, StatusBadge, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

export default function PurchaseHistoryPage() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const limit = useResponsivePageSize({
    minItemWidth: 240,
    gap: 14,
    itemHeight: 300,
    minRows: 2,
    maxRows: 5,
    min: 6,
    max: 40,
  });

  const loaders = useMemo(() => ({
    list: (params, { signal }) => purchases.mine(params, { signal }),
  }), []);
  const params = useMemo(() => ({ list: { limit, ...(page > 1 ? { page } : {}) } }), [page, limit]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);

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
        <PagedState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} emptyText={t('purchases.empty')} onRetry={() => retry('list')} meta={meta} onPageChange={setPage}>
          <>
            <div className="card-grid receipt-grid-page">
              {rows.map((row) => (
                <ReceiptCard
                  key={row.id}
                  title={`${t('purchases.itemId')}: ${row.itemId}`}
                  tone={statusTone('payment', row.paymentStatus)}
                  rows={[
                    { label: t('common.status'), value: <StatusBadge tone={statusTone('payment', row.paymentStatus)}>{statusLabel(t, 'payment', row.paymentStatus)}</StatusBadge> },
                    { label: t('purchases.amount'), value: <Money value={row.amount} currency={row.currency || 'MYR'} /> },
                    ...(row.platformFee != null ? [{ label: t('ux.platformFee'), value: <Money value={row.platformFee} currency="MYR" /> }] : []),
                    { label: t('purchases.purchasedAt'), value: formatDate(row.purchasedAt, i18n.language) },
                    { label: t('purchases.ref'), value: row.externalGatewayRef || t('common.empty') },
                  ]}
                />
              ))}
            </div>
          </>
        </PagedState>
      )}
    />
  );
}
