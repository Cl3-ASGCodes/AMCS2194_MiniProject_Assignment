import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Field from '../../components/Field';
import Modal from '../../components/Modal';

export default function ShareDialog({ open, onClose, onSubmit, busy = false }) {
  const { t } = useTranslation();
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (open) setComment('');
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('social.repost')}
      closeLabel={t('common.close')}
      size="narrow"
      footer={(
        <>
          <button type="button" className="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className="btn" onClick={() => onSubmit(comment.trim())} disabled={busy}>
            {busy ? t('common.loading') : t('social.repost')}
          </button>
        </>
      )}
    >
      <p className="muted wrap-anywhere">{t('social.shareNote')}</p>
      <Field
        as="textarea"
        rows={3}
        label={t('social.shareComment')}
        value={comment}
        maxLength={500}
        onChange={(event) => setComment(event.target.value)}
      />
    </Modal>
  );
}
