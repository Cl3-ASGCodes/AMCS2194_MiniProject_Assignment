import { useId, useState } from 'react';
import Modal from '../Modal';
import { SectionPanel } from './layout';

export default function FormPartial({
  mode = 'invoker',
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onInvoke,
  title,
  invokerLabel,
  invokerClassName = 'link',
  hideInvoker = false,
  className = '',
  footer,
  size = '',
  busy = false,
  closeLabel,
  children,
}) {
  const panelId = useId();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : internalOpen;
  const close = () => {
    if (busy) return;
    if (!isControlled) setInternalOpen(false);
    onOpenChange?.(false);
  };
  const invoke = () => {
    if (onInvoke) {
      onInvoke();
      return;
    }
    if (!isControlled) setInternalOpen(true);
    onOpenChange?.(true);
  };
  const content = typeof children === 'function' ? children({ open, close, invoke, busy }) : children;
  const invoker = hideInvoker ? null : (
    <button type="button" className={invokerClassName} aria-haspopup="dialog" aria-expanded={open} onClick={invoke}>
      {invokerLabel}
    </button>
  );

  if (mode === 'popup') {
    return (
      <>
        {invoker}
        <Modal
          open={open}
          onClose={close}
          title={title}
          closeLabel={closeLabel}
          size={size}
          footer={footer}
        >
          {content}
        </Modal>
      </>
    );
  }

  if (mode === 'panel') {
    return (
      <>
        {!hideInvoker && (
          <button
            type="button"
            className={invokerClassName}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => (open ? close() : invoke())}
          >
            {invokerLabel}
          </button>
        )}
        {open && (
          <SectionPanel id={panelId} title={title} className={`form-partial-panel ui-form-partial-panel ${className}`.trim()}>
            {content}
            {footer}
          </SectionPanel>
        )}
      </>
    );
  }

  return invoker;
}
