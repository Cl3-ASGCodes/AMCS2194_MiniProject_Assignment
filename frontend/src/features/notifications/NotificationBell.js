import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useTranslation } from 'react-i18next';
import api, { getAccessToken } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const userId = user?.id;

  const loadCount = useCallback(async () => {
    try { setUnread((await api.get('/notifications/unread-count')).data.data.count); } catch (_) { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    loadCount();
    // auth is a function so every reconnect uses the CURRENT access token, not the one from first load
    const socket = io({ auth: (cb) => cb({ token: getAccessToken() }) });
    socket.on('notification', (n) => { setItems((cur) => [n, ...cur]); setUnread((c) => c + 1); });
    return () => socket.disconnect();
  }, [userId, loadCount]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) setItems((await api.get('/notifications?limit=10')).data.data);
  };
  const markRead = async () => {
    await api.post('/notifications/read', {});
    setUnread(0);
    setItems((cur) => cur.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
  };

  return (
    <div className="bell">
      <button className="ghost" aria-label={t('notifications.title')} onClick={toggle}>🔔{unread > 0 && <b className="dot">{unread}</b>}</button>
      {open && (
        <div className="menu">
          <div className="row"><strong>{t('notifications.title')}</strong><button className="link" onClick={markRead}>{t('notifications.markRead')}</button></div>
          {items.length === 0 && <p className="muted">{t('notifications.empty')}</p>}
          {items.map((n) => (
            <div key={n.id} className={n.readAt ? 'item' : 'item unread'}>
              <small>{n.type}</small>
              <div className="clamp-two wrap-anywhere" title={typeof n.payload?.text === 'string' ? n.payload.text : undefined}>{n.payload?.text || ''}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
