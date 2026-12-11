import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/ui';
import TipForm from './TipForm';

export default function TipPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  return (
    <>
      <PageHeader
        eyebrow={t('ux.community')}
        title={t('ux.supportTitle')}
        description={t('ux.supportText')}
      />
      <div className="checkout-layout tip-layout">
        <TipForm creatorId={(searchParams.get('creator') || searchParams.get('creatorId') || '').replace(/^@+/, '')} />
      </div>
    </>
  );
}
