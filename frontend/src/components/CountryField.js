import { useTranslation } from 'react-i18next';
import { COUNTRIES, countryName } from '../config/countries';
import Field from './Field';

export default function CountryField({ value, onChange, error, id, label }) {
  const { t } = useTranslation();
  const code = value || '';
  const options = code && !countryName(code)
    ? [{ code, name: code }, ...COUNTRIES]
    : COUNTRIES;

  return (
    <Field
      as="select"
      id={id}
      label={label || t('profile.country')}
      value={code}
      onChange={(event) => onChange(event.target.value || null)}
      error={error}
      help={t('profile.countryHelp')}
    >
      <option value="">{t('profile.countryPlaceholder')}</option>
      {options.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
    </Field>
  );
}
