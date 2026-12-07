import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { users } from '../api/modules';
import { useAuth } from '../auth/AuthContext';
import QuickTourOverlay from './QuickTourOverlay';

export default function TutorialBanner() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user || user.tutorialDismissed) return null;
  const skip = async () => {
    setBusy(true);
    setError('');
    try {
      setUser((await users.updateSettings({ tutorialDismissed: true })).data);
      setOpen(false);
    } catch {
      setError(t('common.error'));
    } finally {
      setBusy(false);
    }
  };
  const steps = [
    [t('ux.explore'), t('ux.tourOne')],
    [t('ux.connect'), t('ux.tourTwo')],
    [t('links.tips'), t('ux.tourThree')],
  ];
  return (
    <>
      <button
        type="button"
        className="ghost quick-tour-invoker"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {t('ux.tourTitle')}
      </button>
      <QuickTourOverlay
        open={open}
        onClose={() => setOpen(false)}
        eyebrow={t('appName')}
        title={t('ux.tourTitle')}
        text={t('tutorial.text')}
        hint={t('ux.tourHint')}
        steps={steps}
        skipLabel={t('skip')}
        closeLabel={t('common.close')}
        busy={busy}
        error={error}
        onSkip={skip}
      />
    </>
  );
}
