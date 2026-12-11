import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { InlineAlert } from '../../components/ui';
import { useToast } from '../../components/Toast';

export default function BecomeCreatorPrompt() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const roleNames = [...(Array.isArray(user?.roles) ? user.roles : []), user?.role, user?.devRole]
    .map((r) => (typeof r === 'string' ? r : r?.roleName || r?.role || r?.name || ''))
    .filter(Boolean);
  if (!user || roleNames.includes('creator') || roleNames.includes('admin')) return null;

  const becomeCreator = async () => {
    setBusy(true);
    setError('');
    try {
      await users.becomeCreator();
      if (reloadUser) await reloadUser();
      notify(t('social.becomeCreatorDone', 'You are now a creator'), 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <InlineAlert tone="info">
      <span>{t('social.becomeCreatorText', 'Become a creator to receive tips and show the Creator badge on your profile.')}</span>{' '}
      <button type="button" className="link" disabled={busy} onClick={becomeCreator}>
        {busy ? t('common.busy') : t('social.becomeCreator', 'Become a creator')}
      </button>
      {error ? <span className="err"> {error}</span> : null}
    </InlineAlert>
  );
}
