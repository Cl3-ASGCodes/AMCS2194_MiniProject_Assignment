import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal';
import TipForm from './TipForm';

export default function TipModal({ open, onClose, creatorId, creatorName }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('social.tipTitle')}
      closeLabel={t('common.close')}
      size="narrow"
    >
      {creatorName && <p className="muted wrap-anywhere">{creatorName}</p>}
      <TipForm compact creatorId={creatorId} creatorName={creatorName} />
    </Modal>
  );
}
