import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useTranslation } from 'react-i18next';
import { errorMessage, getAccessToken } from '../../api/client';
import { notifications } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Icon from '../../components/Icon';
import { InlineAlert } from '../../components/ui';

const keyFor = (item) => (item?.id != null ? String(item.id) : JSON.stringify(item));

// Same-origin by default (Caddy/nginx proxy /socket.io). For the S3-hosted fallback,
// set REACT_APP_SOCKET_URL, or derive it from an absolute REACT_APP_API_URL.
export const resolveSocketUrl = () => {
  const explicit = process.env.REACT_APP_SOCKET_URL;
  if (explicit) return explicit;
  const apiUrl = process.env.REACT_APP_API_URL;
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) return undefined;
  try { return new URL(apiUrl).origin; } catch (_) { return undefined; }
};

export default function NotificationBell() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seen = useRef(new Set());
  const userId = user?.id;

  const loadCount = useCallback(async () => {
    try {
      const result = await notifications.unreadCount();
      setUnread(result?.data?.count ?? 0);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    loadCount();
    const options = { auth: (cb) => cb({ token: getAccessToken() }) };
    const socketUrl = resolveSocketUrl();
    const socket = socketUrl ? io(socketUrl, options) : io(options);
    socket.on('notification', (n) => {
      const key = keyFor(n);
      if (!n || seen.current.has(key)) return;
      seen.current.add(key);
      setItems((cur) => [n, ...cur]);
      if (!n.readAt) setUnread((c) => c + 1);
    });
    return () => socket.disconnect();
  }, [userId, loadCount]);

  const loadItems = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await notifications.list({ limit: 10 });
      const rows = Array.isArray(result?.data) ? result.data : [];
      rows.forEach((n) => seen.current.add(keyFor(n)));
      setItems(rows);
    } catch (err) {
      setError(errorMessage(err));
    } finally { setLoading(false); }
  };

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) await loadItems();
  };

  const markRead = async () => {
    setBusy(true);
    setError('');
    try {
      await notifications.markRead({});
      setUnread(0);
      setItems((cur) => cur.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    } catch (err) {
      setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="bell">
      <button className="ghost" aria-label={t('notifications.title')} disabled={busy} onClick={toggle}>
        <Icon name="bell" size={19} />
        {unread > 0 && <b className="dot">{unread}</b>}
      </button>
      {open && (
        <div className="menu">
          <div className="row">
            <strong>{t('notifications.title')}</strong>
            <button className="link" disabled={busy || loading} onClick={markRead}>{busy ? t('common.busy') : t('notifications.markRead')}</button>
          </div>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
          {loading && <p className="muted" role="status">{t('common.loading')}</p>}
          {!loading && !error && items.length === 0 && <p className="muted">{t('notifications.empty')}</p>}
          {items.map((n) => (
            <div key={keyFor(n)} className={n.readAt ? 'item' : 'item unread'}>
              <small>{t(`notifications.type.${n.type}`, { defaultValue: n.type })}</small>
              <div className="clamp-two wrap-anywhere" title={typeof n.payload?.text === 'string' ? n.payload.text : undefined}>
                {n.payload?.text || (n.type === 'violation.confirmed' ? t('notifications.violationFallback', n.payload || {}) : '')}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
