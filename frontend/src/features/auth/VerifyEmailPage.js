import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

// Target of the link in the verification email: /verify-email?token=...
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { status, reloadUser } = useAuth();
  const { t } = useTranslation();
  const [state, setState] = useState('working');
  const ran = useRef(false); // the token is single-use: StrictMode's double effect must not spend it twice

  useEffect(() => {
    if (ran.current || status === 'loading') return; // wait until we know whether a session exists
    ran.current = true;
    api.post('/auth/verify-email', { token: params.get('token') || '' })
      .then(async () => { setState('ok'); if (status === 'authed') await reloadUser(); })
      .catch(() => setState('failed'));
  }, [params, status, reloadUser]);

  return (
    <div className="card narrow">
      <h1>{state === 'working' ? t('auth.verifying') : state === 'ok' ? t('auth.verified') : t('auth.verifyFailed')}</h1>
      {state !== 'working' && <Link to={status === 'authed' ? '/' : '/login'}>{t('nav.home')}</Link>}
    </div>
  );
}
