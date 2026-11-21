import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';

// Target of the link in the reset email: /reset-password?token=...
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setErrors({}); setBusy(true);
    try { await api.post('/auth/reset-password', { token: params.get('token') || '', password }); setDone(true); }
    catch (err) { setErrors(fieldErrors(err)); setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <form className="card narrow" onSubmit={submit}>
      <h1>{t('auth.resetTitle')}</h1>
      {done ? <><p>{t('auth.resetDone')}</p><Link to="/login">{t('nav.login')}</Link></> : (
        <>
          <Field label={t('auth.newPassword')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} autoComplete="new-password" minLength={8} required />
          {error && !errors.password && <p className="err">{error}</p>}
          <button disabled={busy}>{busy ? t('common.sending') : t('auth.resetBtn')}</button>
        </>
      )}
    </form>
  );
}
