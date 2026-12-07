import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ClearControl } from './InlineSearch';
import { InlineAlert } from './ui';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function QuickTourOverlay({ open, onClose, eyebrow, title, text, hint, steps = [], skipLabel, closeLabel, busy = false, error, onSkip }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const previousFocus = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    previousFocus.current = document.activeElement;
    (panelRef.current?.querySelector(FOCUSABLE) || panelRef.current)?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="quick-tour-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        className="quick-tour-panel"
        role="dialog"
        aria-labelledby={titleId}
        ref={panelRef}
        tabIndex={-1}
        onBlur={(event) => {
          if (event.relatedTarget && panelRef.current?.contains(event.relatedTarget)) return;
          onCloseRef.current?.();
        }}
      >
        <header className="quick-tour-head">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <ClearControl className="modal-close" label={closeLabel} onClick={() => onCloseRef.current?.()} />
        </header>
        <p className="muted">{text}</p>
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        <ol className="tour-list">
          {steps.map(([stepTitle, stepText], index) => (
            <li key={stepTitle}>
              <span>{index + 1}</span>
              <div><strong>{stepTitle}</strong><p className="muted">{stepText}</p></div>
            </li>
          ))}
        </ol>
        <p className="muted">{hint}</p>
        <div className="actions">
          <button type="button" disabled={busy} onClick={onSkip}>{skipLabel}</button>
          <button type="button" className="ghost" onClick={() => onCloseRef.current?.()}>{closeLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
