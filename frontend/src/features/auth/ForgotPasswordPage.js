import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { auth } from '../../api/modules';
import Field from '../../components/Field';
import { InlineAlert } from '../../components/ui';
import AuthShell from './AuthShell';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [field, setField] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setField('');
    setBusy(true);
    try { await auth.forgotPassword({ email }); setSent(true); }
    catch (err) {
      setField(fieldErrors(err).email);
      setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="card narrow" onSubmit={submit} aria-busy={busy}>
        <h1>{t('auth.forgotTitle')}</h1>
        {sent ? <InlineAlert tone="success">{t('auth.linkSent')}</InlineAlert> : (
          <>
            <Field label={t('email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={field} disabled={busy} required />
            {error && !field && <InlineAlert tone="error">{error}</InlineAlert>}
            <button disabled={busy}>{busy ? t('common.sending') : t('auth.sendLink')}</button>
          </>
        )}
        <p className="muted"><Link to="/login">{t('nav.login')}</Link></p>
      </form>
    </AuthShell>
  );
}
