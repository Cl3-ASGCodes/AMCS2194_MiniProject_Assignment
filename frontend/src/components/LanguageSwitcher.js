import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

// Changes the UI language at once and, when signed in, saves it to the account.
export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const { user, setUser } = useAuth();
  const change = async (lang) => {
    i18n.changeLanguage(lang);
    if (user) {
      try { setUser((await api.patch('/users/me/settings', { language: lang })).data.data); } catch (_) { /* UI already switched */ }
    }
  };
  return (
    <select aria-label={t('language')} value={i18n.resolvedLanguage} onChange={(e) => change(e.target.value)}>
      {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  );
}
