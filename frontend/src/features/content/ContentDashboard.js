import { useTranslation } from 'react-i18next';
import MyContentTabs from '../creator/MyContentTabs';
import ContentManagePanel from './ContentManagePanel';

export default function ContentDashboard() {
  const { t } = useTranslation();

  return (
    <div>
      <h1>{t('content.myHub', 'Creator Hub')}</h1>
      <MyContentTabs fallback={<ContentManagePanel />} />
    </div>
  );
}
