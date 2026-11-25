import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { items, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import { ArrowSubmit, ClearableInput } from '../../components/InlineSearch';
import MediaFrame from '../../components/MediaFrame';
import PageState from '../../components/PageState';
import { useToast } from '../../components/Toast';
import { ConfirmDialog, InlineAlert, LimitedText, Money, PageHeader, ReceiptCard, StatusBadge, itemTypeLabel } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useDebouncedValue from '../../hooks/useDebouncedValue';

export default function CheckoutPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const { id } = useParams();
  const [params] = useSearchParams();
  const canAct = user?.accountStatus === 'active';
  const snapName = params.get('name') || '';
  const snapPrice = params.get('price') || '';
  const snapType = params.get('type') || '';
  const snapCreator = params.get('creatorId') || '';
  const snapshotItem = useMemo(() => (snapName ? {
    itemName: snapName,
    price: snapPrice,
    itemType: snapType,
    creatorId: snapCreator,
  } : null), [snapName, snapPrice, snapType, snapCreator]);
  const { currency, setCurrency } = useCurrency();
  const [form, setForm] = useState({ country: '', failPayment: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const debouncedCurrency = useDebouncedValue(currency, 200);
  const debouncedCountry = useDebouncedValue(form.country, 200);

  const loaders = useMemo(() => ({
    item: async (p, { signal }) => {
      try {
        const payload = await items.get(p.id, { signal });
        return { data: payload?.data !== undefined ? payload.data : payload };
      } catch (err) {
        const missing = errorCode(err) === 'NOT_FOUND' || err?.response?.status === 404;
        if (missing && p.snapshotItem) return { data: p.snapshotItem };
        throw err;
      }
    },
    quote: async (p, { signal }) => {
      const amount = Number(p?.amount);
      if (!Number.isFinite(amount) || amount <= 0) return { data: null };
      const country = typeof p.country === 'string' && p.country.length === 2 ? p.country.toUpperCase() : undefined;
      return purchases.quote({ amount, currency: p.currency, ...(country ? { country } : {}) }, { signal });
    },
  }), []);

  const { sections, retry } = useAsyncSections(loaders, {
    item: { id, snapshotItem },
    quote: { amount: null, currency: debouncedCurrency, country: debouncedCountry },
  }, { formatError: errorMessage });

  const item = sections.item.data || snapshotItem;
  const itemImage = item?.mediaUrl || item?.imageUrl || item?.coverUrl || item?.artUrl || '';
  const quoteParams = useMemo(() => ({
    amount: item?.price,
    currency: debouncedCurrency,
    country: debouncedCountry,
  }), [item?.price, debouncedCurrency, debouncedCountry]);

  const quoteLoaders = useMemo(() => ({ quote: loaders.quote }), [loaders]);
  const { sections: quoteSections, retry: retryQuote } = useAsyncSections(quoteLoaders, { quote: quoteParams }, { formatError: errorMessage });
  const preview = quoteSections.quote.data?.data !== undefined ? quoteSections.quote.data.data : quoteSections.quote.data;

  useEffect(() => {
    setMsg(''); setError(''); setErrors({}); setResult(null); setConfirmOpen(false);
  }, [id]);

  const openConfirm = (e) => {
    e.preventDefault();
    setMsg(''); setError(''); setErrors({}); setResult(null);
    if (canAct) setConfirmOpen(true);
  };

  const pay = async () => {
    setConfirmOpen(false);
    setMsg(''); setError(''); setErrors({}); setResult(null);
    if (!canAct) return;
    setBusy(true);
    try {
      const data = await purchases.create(
        {
          itemId: Number(id),
          currency,
          ...(form.country ? { country: form.country.toUpperCase() } : {}),
        },
        { failPayment: form.failPayment },
      );
      const charge = data.data?.charge || null;
      const purchase = data.data?.purchase || {};
      const status = purchase.paymentStatus || charge?.status || '';
      setResult({
        ref: charge?.ref || '',
        amount: charge?.amountCharged,
        status,
        charge,
        currency,
      });
      if (status === 'paid') {
        const successMessage = t('checkout.success');
        setMsg(successMessage);
        notify(successMessage, 'success');
      } else {
        const failedMessage = `${t('checkout.failed')} ${t('checkout.failedText')}`;
        setError(failedMessage);
        notify(failedMessage, 'error');
      }
    } catch (err) {
      const message = errorMessage(err);
      setErrors(fieldErrors(err));
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (value) => {
    if (value === 'paid') return t('ux.statusPaid');
    if (value === 'failed') return t('ux.statusFailed');
    return t('ux.statusPending');
  };

  const itemError = sections.item.error;
  const showItemState = sections.item.loading || (!item && (itemError || !sections.item.loading));

  return (
    <>
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('checkout.title')}
        actions={<Link className="btn ghost" to="/items">{t('checkout.backToItems')}</Link>}
      />
      <PageState
        loading={sections.item.loading && !item}
        error={!item ? itemError : ''}
        empty={!item && !sections.item.loading && !itemError}
        emptyText={t('common.empty')}
        onRetry={() => retry('item')}
      >
        {item ? (
          <>
            {itemError && (
              <InlineAlert tone="error">
                {itemError}{' '}
                <button type="button" className="link" onClick={() => retry('item')}>{t('common.retry')}</button>
              </InlineAlert>
            )}
            <div className="checkout-layout">
              <section className="card checkout-order">
                <MediaFrame
                  className="checkout-order-media"
                  src={itemImage}
                  alt={typeof item?.itemName === 'string' ? item.itemName : ''}
                  ratio="poster"
                />
                <div className="checkout-order-body">
                  <p className="eyebrow">{t('ux.orderSummary')}</p>
                  <h2><LimitedText>{item?.itemName}</LimitedText></h2>
                  <p className="muted clamp-two wrap-anywhere" title={typeof item?.description === 'string' ? item.description : undefined}>{item?.description}</p>
                  <div className="stat-row">
                    <span><strong>{t('items.itemType')}</strong> <span className="wrap-anywhere">{itemTypeLabel(t, item?.itemType)}</span></span>
                    <span><strong>{t('common.amount')}</strong> <Money value={item?.price} currency="MYR" /></span>
                    <span><strong>{t('ux.fromCreator')}</strong> <span className="wrap-anywhere">{item?.creator?.displayName || item?.creator?.username || item?.creatorId}</span></span>
                  </div>
                  {quoteSections.quote.loading && <p className="muted">{t('checkout.previewLoading')}</p>}
                  {!quoteSections.quote.loading && quoteSections.quote.error && (
                    <InlineAlert tone="error">
                      {quoteSections.quote.error}{' '}
                      <button type="button" className="link" onClick={() => retryQuote('quote')}>{t('common.retry')}</button>
                    </InlineAlert>
                  )}
                  {preview && !quoteSections.quote.loading && !quoteSections.quote.error && (
                    <>
                      <p className="fee-note">
                        <strong>{t('checkout.previewLabel')}</strong> <Money value={preview.amountCharged} currency={preview.currency} />
                        {' · '}{t('checkout.previewFee')} <Money value={preview.platformFeeMYR} currency="MYR" />
                      </p>
                      {preview.route && (
                        <div className="route-row"><span>{t('ux.paymentRoute')}</span> <strong className="route-pill">{preview.route}</strong></div>
                      )}
                    </>
                  )}
                  <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
                  <p className="muted">{t('checkout.ownershipNote')}</p>
                  <StatusBadge tone="info">{itemTypeLabel(t, item?.itemType)}</StatusBadge>
                </div>
              </section>
              <form className="card checkout-pay-card" onSubmit={openConfirm}>
                <p className="eyebrow">{t('ux.paymentDetails')}</p>
                <h2>{t('checkout.pay')}</h2>
                <CurrencySelect label={t('checkout.currency')} value={currency} onChange={setCurrency} error={errors.currency} required />
                <ClearableInput label={t('checkout.country')} value={form.country} maxLength={2} onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value.toUpperCase() }))} onClear={() => setForm((prev) => ({ ...prev, country: '' }))} error={errors.country} />
                {process.env.NODE_ENV !== 'production' && (
                  <>
                    <label className="check">
                      <input type="checkbox" checked={form.failPayment} onChange={(e) => setForm({ ...form, failPayment: e.target.checked })} /> {t('checkout.forceFail')}
                    </label>
                    <p className="muted">{t('checkout.forceFailHelp')}</p>
                  </>
                )}
                {!canAct && <InlineAlert tone="warning">{t('unauthorized.text')}</InlineAlert>}
                {error && <InlineAlert tone="error">{error}</InlineAlert>}
                {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
                {errors.itemId && <InlineAlert tone="error">{errors.itemId}</InlineAlert>}
                {canAct && <ArrowSubmit className="block" label={busy ? t('common.saving') : t('checkout.pay')} disabled={busy} />}
              </form>
            </div>
            {result && (
              <ReceiptCard
                title={result.status === 'paid' ? t('checkout.success') : t('checkout.failed')}
                tone={result.status === 'paid' ? 'success' : 'error'}
                status={statusLabel(result.status)}
                charge={result.charge}
                rows={[
                  { label: t('checkout.ref'), value: <span className="wrap-anywhere">{result.ref || t('common.empty')}</span> },
                  { label: t('ux.selectedCurrency'), value: result.currency },
                  ...(result.charge ? [] : [{ label: t('checkout.amountCharged'), value: <Money value={result.amount} currency={result.currency} /> }]),
                ]}
              />
            )}
          </>
        ) : null}
      </PageState>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={pay}
        title={t('checkout.confirmTitle')}
        message={t('checkout.confirmMessage')}
        confirmLabel={t('checkout.confirmPay')}
        busy={busy}
      />
    </>
  );
}
