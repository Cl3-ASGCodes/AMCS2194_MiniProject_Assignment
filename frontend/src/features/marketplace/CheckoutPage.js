import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { items, purchases } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import { InlineAlert, PageHeader, ReceiptCard, StatusBadge } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];

export default function CheckoutPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { id } = useParams();
  const canAct = user?.accountStatus === 'active';
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState({ currency: 'MYR', country: '', failPayment: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);

  const fetchItem = useCallback(async () => {
    const data = await items.list({ limit: 100 });
    return (data.data || []).find((row) => String(row.id) === String(id)) || null;
  }, [id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    fetchItem()
      .then((found) => { if (active) setItem(found); })
      .catch((err) => { if (active) { setItem(null); setLoadError(errorMessage(err)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchItem, retry]);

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
      const charge = data.data?.charge || {};
      const purchase = data.data?.purchase || {};
      const status = purchase.paymentStatus || charge.status || '';
      setResult({ ref: charge.ref || '', amount: charge.amountCharged, status });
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
          <h2>{item.itemName}</h2>
          <p className="muted">{item.description}</p>
          <div className="stat-row">
            <span><strong>{t('items.itemType')}</strong> {item.itemType}</span>
            <span><strong>{t('common.amount')}</strong> {item.price}</span>
            <span><strong>{t('ux.fromCreator')}</strong> {item.creatorId}</span>
          </div>
          <p className="muted">{t('checkout.ownershipNote')}</p>
          <StatusBadge tone="info">{item.itemType}</StatusBadge>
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
          rows={[
            { label: t('common.status'), value: statusLabel(result.status) },
            { label: t('checkout.ref'), value: result.ref || t('common.empty') },
            { label: t('checkout.amountCharged'), value: result.amount },
          ]}
        />
      )}
    </PageState>
  );
}
