import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';
import { InlineAlert } from '../../components/ui';
import AuthShell from './AuthShell';

export default function RegisterPage() {
  const { register } = useAuth();
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setErrors({});
    try { await register({ ...form, language: i18n.resolvedLanguage }); nav('/', { replace: true }); }
    catch (err) { setErrors(fieldErrors(err)); setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="card narrow" onSubmit={submit} aria-busy={busy}>
        <h1>{t('auth.registerTitle')}</h1>
        <Field label={t('username')} value={form.username} onChange={set('username')} error={errors.username} autoComplete="username" disabled={busy} required />
        <Field label={t('email')} type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" disabled={busy} required />
        <Field label={t('password')} type="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" minLength={8} disabled={busy} required />
        {error && !Object.keys(errors).length && <InlineAlert tone="error">{error}</InlineAlert>}
        <button disabled={busy}>{t('auth.registerBtn')}</button>
        <p className="muted">{t('auth.haveAccount')} <Link to="/login">{t('nav.login')}</Link></p>
      </form>
    </AuthShell>
  );
}
