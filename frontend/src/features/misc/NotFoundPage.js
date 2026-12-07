import { useTranslation } from 'react-i18next';
import { StatePage } from '../../components/ui';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <StatePage
      eyebrow={`${t('common.status')} · 404`}
      title={t('ux.notFoundTitle')}
      description={t('ux.notFoundText')}
      actionLabel={t('ux.goHome')}
      actionTo="/"
    />
  );
}
