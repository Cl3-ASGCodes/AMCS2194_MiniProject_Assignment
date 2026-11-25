import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ClearControl } from './InlineSearch';

const ToastContext = createContext({ notify: () => {}, dismiss: () => {} });

const TONES = ['success', 'error', 'warning', 'info'];

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback((message, tone = 'success') => {
    const id = nextId.current + 1;
    nextId.current = id;
    setToasts((current) => [...current, { id, message, tone }]);
    return id;
  }, []);

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div className={`toast ${TONES.includes(toast.tone) ? toast.tone : 'info'}`} key={toast.id} role="status">
            <span className="toast-message">{toast.message}</span>
            <ClearControl className="toast-dismiss" label="Dismiss" onClick={() => dismiss(toast.id)} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export default ToastProvider;
