import { useTranslation } from 'react-i18next';
import Field from './Field';
import { CURRENCIES } from '../config/currency';

export default function CurrencySelect({ value, onChange, label, error, required = false, disabled = false }) {
  const { t } = useTranslation();
  return (
    <Field as="select" label={label || t('ux.selectedCurrency')} value={value} onChange={(event) => onChange(event.target.value)} error={error} required={required} disabled={disabled}>
      {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
    </Field>
  );
}
