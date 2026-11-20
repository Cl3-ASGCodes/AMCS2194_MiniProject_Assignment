import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { StatePage } from '../../components/ui';

export default function UnauthorizedPage({ text }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const message = text || (user?.accountStatus === 'pending' ? t('unauthorized.verifyText') : t('unauthorized.text'));
  return (
    <StatePage
      eyebrow={`${t('common.status')} · 403`}
      title={t('unauthorized.title')}
      description={message}
      actionLabel={t('unauthorized.home')}
      actionTo="/"
    />
  );
}
