import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { items, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { InlineAlert, LimitedText, Money, PageHeader, ReceiptCard, StatusBadge } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];

export default function CheckoutPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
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
  const [item, setItem] = useState(snapshotItem);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState({ currency: 'MYR', country: '', failPayment: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const fetchItem = useCallback(async () => {
    const data = await items.list({ limit: 100 });
    return (data.data || []).find((row) => String(row.id) === String(id)) || snapshotItem;
  }, [id, snapshotItem]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    if (snapshotItem) setItem(snapshotItem);
    fetchItem()
      .then((found) => { if (active) setItem(found || snapshotItem); })
      .catch((err) => {
        if (active) {
          setItem(snapshotItem);
          if (!snapshotItem) setLoadError(errorMessage(err));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchItem, retry, snapshotItem]);

  useEffect(() => {
    let active = true;
    const amount = Number(item?.price);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPreview(null);
      return undefined;
    }
    setPreviewLoading(true);
    const country = form.country.length === 2 ? form.country.toUpperCase() : undefined;
    const timer = setTimeout(() => {
      purchases.quote({ amount, currency: form.currency, ...(country ? { country } : {}) })
        .then((data) => { if (active) setPreview(data?.data || data); })
        .catch(() => { if (active) setPreview(null); })
        .finally(() => { if (active) setPreviewLoading(false); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [item?.price, form.currency, form.country]);

  const pay = async (e) => {
    e.preventDefault();
    setMsg(''); setError(''); setErrors({}); setResult(null);
    if (!canAct) return;
    setBusy(true);
    try {
      const data = await purchases.create(
        {
          itemId: Number(id),
          currency: form.currency,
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
        currency: form.currency,
      });
      if (status === 'paid') setMsg(t('checkout.success'));
      else setError(`${t('checkout.failed')} ${t('checkout.failedText')}`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (value) => {
    if (value === 'paid') return t('ux.statusPaid');
    if (value === 'failed') return t('ux.statusFailed');
    return t('ux.statusPending');
  };

  const typeLabel = (value) => {
    if (value === 'commission') return t('items.commission');
    if (value === 'skin') return t('items.skin');
    if (value === 'tip') return t('items.tipType');
    if (value === 'other') return t('items.other');
    return value;
  };

  return (
    <PageState
      loading={loading}
      error={loadError}
      empty={!item}
      emptyText={t('common.empty')}
      onRetry={() => setRetry((value) => value + 1)}
    >
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('checkout.title')}
        actions={<Link className="btn ghost" to="/items">{t('checkout.backToItems')}</Link>}
      />
      <div className="checkout-layout">
        <section className="card">
          <p className="eyebrow">{t('ux.orderSummary')}</p>
          <h2><LimitedText>{item?.itemName}</LimitedText></h2>
          <p className="muted clamp-two wrap-anywhere" title={typeof item?.description === 'string' ? item.description : undefined}>{item?.description}</p>
          <div className="stat-row">
            <span><strong>{t('items.itemType')}</strong> <span className="wrap-anywhere">{typeLabel(item?.itemType)}</span></span>
            <span><strong>{t('common.amount')}</strong> <Money value={item?.price} currency="MYR" /></span>
            <span><strong>{t('ux.fromCreator')}</strong> <span className="wrap-anywhere">{item?.creatorId}</span></span>
          </div>
          {previewLoading && <p className="muted">{t('checkout.previewLoading')}</p>}
          {preview && (
            <p className="fee-note">
              <strong>{t('checkout.previewLabel')}</strong> <Money value={preview.amountCharged} currency={preview.currency} />
              {' · '}{t('checkout.previewFee')} <Money value={preview.platformFeeMYR} currency="MYR" />
            </p>
          )}
          <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
          <p className="muted">{t('checkout.ownershipNote')}</p>
          <StatusBadge tone="info">{typeLabel(item?.itemType)}</StatusBadge>
        </section>
        <form className="card" onSubmit={pay}>
          <p className="eyebrow">{t('ux.paymentDetails')}</p>
          <h2>{t('checkout.pay')}</h2>
          <Field as="select" label={t('checkout.currency')} value={form.currency} required onChange={(e) => setForm({ ...form, currency: e.target.value })} error={errors.currency}>
            {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          </Field>
          <Field label={t('checkout.country')} value={form.country} maxLength={2} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })} error={errors.country} />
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
          {canAct && <button type="submit" className="block" disabled={busy}>{busy ? t('common.saving') : t('checkout.pay')}</button>}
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
    </PageState>
  );
}
