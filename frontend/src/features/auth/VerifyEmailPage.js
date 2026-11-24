import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { auth } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { InlineAlert } from '../../components/ui';
import AuthShell from './AuthShell';

// Target of the link in the verification email: /verify-email?token=...
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { status, reloadUser } = useAuth();
  const { t } = useTranslation();
  const token = params.get('token') || '';
  const [state, setState] = useState(token ? 'working' : 'failed');
  const [resent, setResent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ran = useRef(false); // the token is single-use: StrictMode's double effect must not spend it twice

  const verify = useCallback(async () => {
    if (ran.current || !token) return;
    ran.current = true;
    setState('working'); setError(''); setResent(false); setBusy(true);
    try {
      await auth.verifyEmail({ token });
      setState('ok');
      if (status === 'authed') await reloadUser();
    } catch (err) {
      setState('failed');
      setError(errorMessage(err));
    } finally { setBusy(false); }
  }, [token, status, reloadUser]);

  useEffect(() => {
    if (status === 'loading') return; // wait until we know whether a session exists
    verify();
  }, [status, verify]);

  const resend = async () => {
    setBusy(true); setError('');
    try { await auth.resendVerification(); setResent(true); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const retry = () => { ran.current = false; verify(); };

  return (
    <AuthShell>
      <div className="card narrow" aria-busy={busy}>
        <h1>{state === 'working' ? t('auth.verifying') : state === 'ok' ? t('auth.verified') : t('auth.verifyFailed')}</h1>
        {state !== 'working' && (
          <InlineAlert tone={resent || state === 'ok' ? 'success' : 'error'}>
            {resent ? t('auth.resent') : state === 'ok' ? t('auth.verified') : error || t('auth.verifyFailed')}
          </InlineAlert>
        )}
        {state === 'failed' && token && (
          <button type="button" className="ghost" disabled={busy} onClick={retry}>{t('common.retry')}</button>
        )}
        {state === 'failed' && status === 'authed' && (
          <button type="button" className="ghost" disabled={busy} onClick={resend}>{t('auth.resend')}</button>
        )}
        {state !== 'working' && <Link to={status === 'authed' ? '/' : '/login'}>{t('nav.home')}</Link>}
      </div>
    </AuthShell>
  );
}
