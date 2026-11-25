import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from './ui';

export default function ConfirmButton({
  onClick,
  message,
  className = 'danger-btn',
  children,
  confirmLabel,
  tone = 'error',
  title: buttonTitle,
  ...props
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={className} title={buttonTitle} {...props} onClick={() => setOpen(true)}>
        {children}
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          onClick?.();
        }}
        title={t('common.confirm')}
        message={message}
        confirmLabel={confirmLabel}
        tone={tone}
      />
    </>
  );
}
