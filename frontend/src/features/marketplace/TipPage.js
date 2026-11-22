import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { tips } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import { Avatar, InlineAlert, Money, PageHeader, ReceiptCard } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];
const PRESETS = [5, 10, 25, 50];
const emptyForm = { creatorId: '', amount: '', currency: 'MYR', country: '', message: '', failPayment: false };

export default function TipPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const canAct = user?.accountStatus === 'active';
  const [form, setForm] = useState(() => ({ ...emptyForm, creatorId: searchParams.get('creatorId') || '' }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);

  useEffect(() => {
    const creatorId = searchParams.get('creatorId');
    if (creatorId) setForm((prev) => ({ ...prev, creatorId }));
  }, [searchParams]);

  const send = async (e) => {
    e.preventDefault();
    setMsg(''); setError(''); setErrors({}); setResult(null);
    if (!canAct) return;
    setBusy(true);
    try {
      const data = await tips.create(
        {
          creatorId: Number(form.creatorId),
          amount: Number(form.amount),
          currency: form.currency,
          ...(form.country ? { country: form.country.toUpperCase() } : {}),
          ...(form.message ? { message: form.message } : {}),
        },
        { failPayment: form.failPayment },
      );
      const charge = data.data?.charge || null;
      const tip = data.data?.tip || {};
      const status = tip.paymentStatus || charge?.status || '';
      setResult({
        ref: charge?.ref || '',
        amount: charge?.amountCharged,
        status,
        charge,
        currency: form.currency,
      });
      if (status === 'paid') setMsg(t('tips.success'));
      else setError(`${t('tips.failed')} ${t('tips.failedText')}`);
    } catch (err) {
      const code = errorCode(err);
      if (code === 'SELF_TIP') setError(t('tips.self'));
      else if (code === 'PAYMENT_FAILED') setError(t('tips.failed'));
      else setError(errorMessage(err));
      setErrors(fieldErrors(err));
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
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('ux.supportTitle')}
        description={t('ux.supportText')}
      />
      <div className="checkout-layout">
        <section className="card support-card">
          <Avatar name={form.creatorId || '?'} size="large" />
          <h2>{t('ux.supportTitle')}</h2>
          <p className="muted">{t('ux.supportNote')}</p>
          <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
        </section>
        <form className="card" onSubmit={send}>
          <p className="eyebrow">{t('ux.chooseAmount')}</p>
          <div className="actions preset-actions">
            {PRESETS.map((amount) => (
              <button
                key={amount}
                type="button"
                className={String(form.amount) === String(amount) ? '' : 'ghost'}
                onClick={() => setForm((prev) => ({ ...prev, amount: String(amount) }))}
              >
                {amount}
              </button>
            ))}
          </div>
          <Field label={t('tips.creatorId')} type="number" min="1" value={form.creatorId} required onChange={(e) => setForm({ ...form, creatorId: e.target.value })} error={errors.creatorId} />
          <Field label={t('tips.amount')} type="number" min="0.01" step="0.01" value={form.amount} required onChange={(e) => setForm({ ...form, amount: e.target.value })} error={errors.amount} />
          <Field as="select" label={t('tips.currency')} value={form.currency} required onChange={(e) => setForm({ ...form, currency: e.target.value })} error={errors.currency}>
            {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
          </Field>
          <Field label={t('tips.country')} value={form.country} maxLength={2} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })} error={errors.country} />
          <Field as="textarea" rows={3} label={t('tips.message')} value={form.message} maxLength={255} onChange={(e) => setForm({ ...form, message: e.target.value })} error={errors.message} />
          {process.env.NODE_ENV !== 'production' && (
            <label className="check">
              <input type="checkbox" checked={form.failPayment} onChange={(e) => setForm({ ...form, failPayment: e.target.checked })} /> {t('tips.forceFail')}
            </label>
          )}
          {!canAct && <InlineAlert tone="warning">{t('ux.signInToSupport')}</InlineAlert>}
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
          {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
          {canAct && <button type="submit" className="block" disabled={busy}>{busy ? t('common.saving') : t('tips.send')}</button>}
        </form>
      </div>
      {result && (
        <ReceiptCard
          title={result.status === 'paid' ? t('tips.success') : t('tips.failed')}
          tone={result.status === 'paid' ? 'success' : 'error'}
          status={statusLabel(result.status)}
          charge={result.charge}
          rows={[
            { label: t('tips.ref'), value: result.ref || t('common.empty') },
            { label: t('ux.selectedCurrency'), value: result.currency },
            ...(result.charge ? [] : [{ label: t('checkout.amountCharged'), value: <Money value={result.amount} currency={result.currency} /> }]),
          ]}
        />
      )}
    </>
  );
}
