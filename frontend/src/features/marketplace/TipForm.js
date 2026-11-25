import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { tips } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import Field from '../../components/Field';
import { ArrowSubmit, ClearableInput } from '../../components/InlineSearch';
import Icon from '../../components/Icon';
import LocalizedMoney from '../../components/LocalizedMoney';
import { useToast } from '../../components/Toast';
import { Avatar, InlineAlert, Money, ReceiptCard } from '../../components/ui';

const PRESETS = [5, 10, 25, 50];
const emptyForm = { creatorId: '', amount: '', country: '', message: '', failPayment: false };

export default function TipForm({ creatorId = '', creatorName = '', compact = false, onSuccess }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const canAct = user?.accountStatus === 'active';
  const { currency, setCurrency } = useCurrency();
  const [form, setForm] = useState(() => ({ ...emptyForm, creatorId: String(creatorId || '') }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);

  useEffect(() => {
    setForm((prev) => ({ ...prev, creatorId: String(creatorId || '') }));
  }, [creatorId]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const send = async (event) => {
    event.preventDefault();
    setMsg(''); setError(''); setErrors({}); setResult(null);
    if (!canAct) return;
    setBusy(true);
    try {
      const data = await tips.create(
        {
          creatorId: Number(form.creatorId),
          amount: Number(form.amount),
          currency,
          ...(form.country ? { country: form.country.toUpperCase() } : {}),
          ...(form.message ? { message: form.message } : {}),
        },
        { failPayment: form.failPayment },
      );
      const charge = data.data?.charge || null;
      const tip = data.data?.tip || {};
      const status = tip.paymentStatus || charge?.status || '';
      const next = {
        ref: charge?.ref || '',
        amount: charge?.amountCharged,
        status,
        charge,
        currency,
      };
      setResult(next);
      if (status === 'paid') {
        const successMessage = t('tips.success');
        setMsg(successMessage);
        notify(successMessage, 'success');
        onSuccess?.(next);
      } else {
        const failedMessage = `${t('tips.failed')} ${t('tips.failedText')}`;
        setError(failedMessage);
        notify(failedMessage, 'error');
      }
    } catch (err) {
      const code = errorCode(err);
      const message = code === 'SELF_TIP' ? t('tips.self')
        : code === 'PAYMENT_FAILED' ? t('tips.failed')
          : errorMessage(err);
      setError(message);
      notify(message, 'error');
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
      {!compact && (
        <section className="card support-card">
          <span className="support-mark" aria-hidden="true"><Icon name="gift" size={26} /></span>
          <Avatar name={creatorName || form.creatorId || '?'} size="large" />
          <h2>{t('ux.supportTitle')}</h2>
          <p className="muted">{t('ux.supportNote')}</p>
          <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
        </section>
      )}
      <form className={compact ? 'tip-form' : 'card'} onSubmit={send}>
        <p className="eyebrow">{t('ux.chooseAmount')}</p>
        <div className="actions preset-actions">
          {PRESETS.map((amount) => (
            <button
              key={amount}
              type="button"
              className={String(form.amount) === String(amount) ? 'selected' : 'ghost'}
              onClick={() => setForm((prev) => ({ ...prev, amount: String(amount) }))}
            >
              {amount} {currency}
            </button>
          ))}
        </div>
        {!creatorId && <ClearableInput label={t('tips.creatorId')} type="number" min="1" value={form.creatorId} required onChange={(e) => setField('creatorId', e.target.value)} onClear={() => setField('creatorId', '')} error={errors.creatorId} />}
        <ClearableInput label={t('tips.amount')} type="number" min="0.01" step="0.01" value={form.amount} required onChange={(e) => setField('amount', e.target.value)} onClear={() => setField('amount', '')} error={errors.amount} />
        <CurrencySelect label={t('tips.currency')} value={currency} onChange={setCurrency} error={errors.currency} required />
        <ClearableInput label={t('tips.country')} value={form.country} maxLength={2} onChange={(e) => setField('country', e.target.value.toUpperCase())} onClear={() => setField('country', '')} error={errors.country} />
        {Number(form.amount) > 0 && (
          <div className="summary-row"><span>{t('ux.localizedPrice')}</span><strong><LocalizedMoney value={form.amount} currency={currency} country={form.country} /></strong></div>
        )}
        <ClearableInput as="textarea" rows={3} label={t('tips.message')} value={form.message} maxLength={255} onChange={(e) => setField('message', e.target.value)} onClear={() => setField('message', '')} error={errors.message} />
        {process.env.NODE_ENV !== 'production' && (
          <label className="check">
            <input type="checkbox" checked={form.failPayment} onChange={(e) => setForm({ ...form, failPayment: e.target.checked })} /> {t('tips.forceFail')}
          </label>
        )}
        {!canAct && <InlineAlert tone="warning">{t('ux.signInToSupport')}</InlineAlert>}
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        {canAct && <ArrowSubmit className="block" label={busy ? t('common.sending') : t('tips.send')} disabled={busy} />}
      </form>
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
