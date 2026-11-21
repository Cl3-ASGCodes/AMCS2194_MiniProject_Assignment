import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import Field from '../../components/Field';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try { await api.post('/auth/forgot-password', { email }); setSent(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <form className="card narrow" onSubmit={submit}>
      <h1>{t('auth.forgotTitle')}</h1>
      {sent ? <p>{t('auth.linkSent')}</p> : (
        <>
          <Field label={t('email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {error && <p className="err">{error}</p>}
          <button disabled={busy}>{busy ? t('common.sending') : t('auth.sendLink')}</button>
        </>
      )}
      <p className="muted"><Link to="/login">{t('nav.login')}</Link></p>
    </form>
  );
}
