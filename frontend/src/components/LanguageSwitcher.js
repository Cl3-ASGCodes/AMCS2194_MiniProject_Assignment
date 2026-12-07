import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n';
import { users } from '../api/modules';
import { useAuth } from '../auth/AuthContext';
import { InlineAlert } from './ui';

// Changes the UI language at once and, when signed in, saves it to the account.
export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const { user, setUser } = useAuth();
  const [error, setError] = useState('');
  const change = async (lang) => {
    i18n.changeLanguage(lang);
    setError('');
    if (user) {
      try { setUser((await users.updateSettings({ language: lang })).data); }
      catch { setError(t('common.error')); }
    }
  };
  return (
    <>
      <select aria-label={t('language')} value={i18n.resolvedLanguage} onChange={(e) => change(e.target.value)}>
        {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
    </>
  );
}
