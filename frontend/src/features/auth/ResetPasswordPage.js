import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { auth } from '../../api/modules';
import Field from '../../components/Field';
import { InlineAlert } from '../../components/ui';
import AuthShell from './AuthShell';

// Target of the link in the reset email: /reset-password?token=...
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setErrors({}); setBusy(true);
    try { await auth.resetPassword({ token: params.get('token') || '', password }); setDone(true); }
    catch (err) { setErrors(fieldErrors(err)); setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="card narrow" onSubmit={submit} aria-busy={busy}>
        <h1>{t('auth.resetTitle')}</h1>
        {done ? (
          <>
            <InlineAlert tone="success">{t('auth.resetDone')}</InlineAlert>
            <Link to="/login">{t('nav.login')}</Link>
          </>
        ) : (
          <>
            <Field label={t('auth.newPassword')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} autoComplete="new-password" minLength={8} disabled={busy} required />
            {errors.token && <InlineAlert tone="error">{errors.token}</InlineAlert>}
            {error && !errors.password && !errors.token && <InlineAlert tone="error">{error}</InlineAlert>}
            <button disabled={busy}>{busy ? t('common.sending') : t('auth.resetBtn')}</button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
