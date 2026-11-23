import { useTranslation } from 'react-i18next';
import Field from '../../components/Field';
import Modal from '../../components/Modal';
import { InlineAlert, LimitedText, Money, StatusBadge } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];

export default function SubscribeDialog({
  open,
  tier,
  currency = 'MYR',
  currencies = CURRENCIES,
  onCurrencyChange,
  busy = false,
  failPayment = false,
  onClose,
  onConfirm,
}) {
  const { t } = useTranslation();
  if (!tier) return null;
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={t('subscriptions.confirmTitle')}
      closeLabel={t('common.close')}
      size="narrow"
      footer={(
        <>
          <button type="button" className="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className="btn" onClick={onConfirm} disabled={busy}>
            {busy ? t('common.saving') : t('subscriptions.confirmSubscribe')}
          </button>
        </>
      )}
    >
      <div className="subscribe-summary">
        <p className="wrap-anywhere"><LimitedText>{tier.tierName}</LimitedText></p>
        <div className="payment-summary">
          <div className="summary-row"><span>{t('ux.baseMYR')}</span><strong><Money value={tier.price} currency={tier.currency || 'MYR'} /></strong></div>
          <div className="summary-row"><span>{t('tiers.billingCycle')}</span><strong>{t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}</strong></div>
        </div>
        {typeof onCurrencyChange === 'function' && (
          <Field as="select" label={t('ux.selectedCurrency')} value={currency} onChange={(event) => onCurrencyChange(event.target.value)}>
            {currencies.map((option) => <option key={option} value={option}>{option}</option>)}
          </Field>
        )}
        <p className="muted wrap-anywhere">{t('subscriptions.confirmMessage', { tier: tier.tierName, currency })}</p>
        <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
        {failPayment && <InlineAlert tone="warning">{t('checkout.forceFail')}</InlineAlert>}
        <StatusBadge tone="info">{currency}</StatusBadge>
      </div>
    </Modal>
  );
}
