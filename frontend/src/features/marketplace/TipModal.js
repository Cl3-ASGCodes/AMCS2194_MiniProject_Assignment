import { useTranslation } from 'react-i18next';
import { FormPartial } from '../../components/ui';
import TipForm from './TipForm';

export default function TipModal({ open, onClose, creatorId, creatorName }) {
  const { t } = useTranslation();
  return (
    <FormPartial
      mode="popup"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title={t('social.tipTitle')}
      closeLabel={t('common.close')}
      size="narrow"
      hideInvoker
    >
      {creatorName && <p className="muted wrap-anywhere">{creatorName}</p>}
      <TipForm compact creatorId={creatorId} creatorName={creatorName} />
    </FormPartial>
  );
}
