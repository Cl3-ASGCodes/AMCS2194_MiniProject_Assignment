import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage, fieldErrors } from '../../api/client';
import DevRoleSwitcher from '../../components/DevRoleSwitcher';
import Field from '../../components/Field';
import { FormNotice } from '../../components/ui';
import AuthShell from './AuthShell';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useTranslation();
  const nav = useNavigate();
  const from = useLocation().state?.from || '/';
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    try { await login(form); nav(from, { replace: true }); }
    catch (err) {
      setFields(fieldErrors(err));
      setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="card narrow" onSubmit={submit} aria-busy={busy}>
        <h1>{t('auth.loginTitle')}</h1>
        <Field label={t('auth.identifier')} value={form.identifier} onChange={set('identifier')} error={fields.identifier} autoComplete="username" disabled={busy} required />
        <Field label={t('password')} type="password" value={form.password} onChange={set('password')} error={fields.password} autoComplete="current-password" disabled={busy} required />
        <FormNotice error={error} />
        <button disabled={busy}>{t('auth.loginBtn')}</button>
        <p className="muted"><Link to="/forgot-password">{t('auth.forgot')}</Link></p>
        <p className="muted">{t('auth.noAccount')} <Link to="/register">{t('nav.register')}</Link></p>
        <div className="auth-dev-tools">
          <DevRoleSwitcher />
        </div>
      </form>
    </AuthShell>
  );
}
