import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage } from '../../api/client';
import Field from '../../components/Field';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useTranslation();
  const nav = useNavigate();
  const from = useLocation().state?.from || '/';
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await login(form); nav(from, { replace: true }); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <form className="card narrow" onSubmit={submit}>
      <h1>{t('auth.loginTitle')}</h1>
      <Field label={t('auth.identifier')} value={form.identifier} onChange={set('identifier')} autoComplete="username" required />
      <Field label={t('password')} type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required />
      {error && <p className="err">{error}</p>}
      <button disabled={busy}>{t('auth.loginBtn')}</button>
      <p className="muted"><Link to="/forgot-password">{t('auth.forgot')}</Link></p>
      <p className="muted">{t('auth.noAccount')} <Link to="/register">{t('nav.register')}</Link></p>
    </form>
  );
}
