import { useTranslation } from 'react-i18next';
import Modal from '../Modal';
import { InlineAlert } from './primitives';

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel, cancelLabel, tone = 'warning', busy = false }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      size="narrow"
      tone={tone}
      footer={(
        <>
          <button type="button" className="ghost" onClick={onClose} disabled={busy}>{cancelLabel || t('common.cancel')}</button>
          <button type="button" className={tone === 'error' ? 'danger-btn' : 'btn'} onClick={onConfirm} disabled={busy}>{confirmLabel || t('common.confirm')}</button>
        </>
      )}
    >
      <p className="wrap-anywhere">{message}</p>
    </Modal>
  );
}

export function StatusDialog({ open, onClose, title, message, tone = 'info' }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      size="narrow"
      tone={tone}
      footer={<button type="button" className="btn" onClick={onClose}>{t('common.close')}</button>}
    >
      <InlineAlert tone={tone}>{message}</InlineAlert>
    </Modal>
  );
}
