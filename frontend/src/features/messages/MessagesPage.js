import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import ReportForm from '../moderation/ReportForm';

const EMPTY_STATE = {
  status: 'accepted',
  blockedByMe: false,
  blockedByThem: false,
  outgoingRequest: false,
  reportedByMe: false,
};

export default function MessagesPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeUserId = searchParams.get('with'); // e.g., /messages?with=5

  const [conversations, setConversations] = useState([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requestStatus, setRequestStatus] = useState('accepted'); // pending | accepted | rejected | blocked
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByThem, setBlockedByThem] = useState(false);
  const [outgoingRequest, setOutgoingRequest] = useState(false);
  const [reported, setReported] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const messagesEndRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const applyState = useCallback((state) => {
    const next = state || {};
    setRequestStatus(next.status || 'accepted');
    setBlockedByMe(Boolean(next.blockedByMe));
    setBlockedByThem(Boolean(next.blockedByThem));
    setOutgoingRequest(Boolean(next.outgoingRequest));
    setReported(Boolean(next.reportedByMe));
  }, []);

  const refreshState = useCallback(async () => {
    if (!activeUserId) return;
    try {
      const res = await api.get(`/messages/${activeUserId}/state`);
      applyState(res.data?.data ?? res.data);
    } catch (_) {
      // The conversation still loads even if the state lookup fails.
    }
  }, [activeUserId, applyState]);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setConversationsLoading(true);
    try {
      const res = await api.get('/messages');
      const payload = res.data?.data ?? res.data;
      setConversations(payload?.rows || []);
    } catch (_) {
      // The sidebar list is non-critical; the chat still works via ?with=.
    } finally {
      if (!silent) setConversationsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Fetch conversation history and persisted relationship state when the active user changes.
  useEffect(() => {
    if (!activeUserId) {
      setMessages([]);
      setLoading(false);
      setError('');
      applyState(EMPTY_STATE);
      return undefined;
    }

    let cancelled = false;
    setMessages([]);
    setLoading(true);
    setError('');
    applyState(EMPTY_STATE);

    api.get(`/messages/${activeUserId}?limit=100`)
      .then((res) => {
        if (cancelled) return;
        // Pagination helper returns { rows, meta } at the response root,
        // but older callers also wrapped it as { data: { rows, meta } }.
        const payload = res.data?.data ?? res.data;
        const fetched = payload?.rows || [];
        setMessages([...fetched].reverse());
        setTimeout(scrollToBottom, 100);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    api.get(`/messages/${activeUserId}/state`)
      .then((res) => {
        if (!cancelled) applyState(res.data?.data ?? res.data);
      })
      .catch(() => {
        // State is optional for older backends; keep the accepted default.
      });

    return () => { cancelled = true; };
  }, [activeUserId, applyState, scrollToBottom]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!content.trim() || !activeUserId || requestStatus !== 'accepted') return;

    const msgBody = content.trim();
    setContent(''); // Clear input immediately for better UX
    setError('');

    try {
      const res = await api.post(`/messages/${activeUserId}`, { messageBody: msgBody });
      // Send wraps the created row as { data: message }; accept both shapes.
      setMessages((prev) => [...prev, res.data?.data ?? res.data]);
      setTimeout(scrollToBottom, 50);
      // The first message may have opened an outgoing request and a new inbox row.
      refreshState();
      loadConversations({ silent: true });
    } catch (err) {
      setError(errorMessage(err));
      setContent(msgBody); // Restore text if it failed
    }
  };

  const toggleBlock = async () => {
    if (!activeUserId || actionBusy) return;
    setActionBusy(true);
    setError('');
    try {
      const res = blockedByMe
        ? await api.delete(`/messages/${activeUserId}/block`)
        : await api.post(`/messages/${activeUserId}/block`);
      applyState(res.data?.data ?? res.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const respondToRequest = async (action) => {
    if (!activeUserId || actionBusy) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await api.post(`/messages/${activeUserId}/request`, { action });
      applyState(res.data?.data ?? res.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const inputLocked = requestStatus !== 'accepted';
  const placeholder = requestStatus === 'blocked'
    ? (blockedByThem && !blockedByMe ? t('messages.blockedYouShort', 'This user has blocked you.') : t('messages.youBlockedShort', 'You have blocked this user.'))
    : requestStatus === 'pending'
      ? t('messages.acceptToReply', 'Accept the message request to reply.')
      : requestStatus === 'rejected'
        ? t('messages.requestRejected', 'This message request was rejected.')
        : t('messages.typePlaceholder', 'Type a message...');

  return (
    <div className="messages-container" style={{ display: 'grid', gridTemplateColumns: '280px 1fr', height: 'calc(100vh - 120px)', background: '#121214', borderRadius: '12px', border: '1px solid #27272a', overflow: 'hidden' }}>
      {/* Sidebar (Inbox) */}
      <div className="inbox-sidebar" style={{ background: '#18181b', borderRight: '1px solid #27272a', display: 'flex', flexDirection: 'column' }}>
        <div className="inbox-header" style={{ padding: '16px', fontWeight: 'bold', borderBottom: '1px solid #27272a' }}>{t('messages.inbox', 'Inbox')}</div>
        <div className="inbox-list" style={{ padding: '8px', overflowY: 'auto', flex: 1 }}>
          {conversationsLoading && conversations.length === 0 && (
            <p className="muted" style={{ textAlign: 'center', padding: '16px', fontSize: '13px' }}>
              {t('loading', 'Loading...')}
            </p>
          )}
          {!conversationsLoading && conversations.length === 0 && (
            <p className="muted" style={{ textAlign: 'center', padding: '16px', fontSize: '13px' }}>
              {t('messages.noConversations', 'No conversations yet.')}
            </p>
          )}
          {conversations.map((conversation) => {
            const partner = conversation.partner || {};
            const lastMessage = conversation.lastMessage || {};
            const isActive = String(partner.id) === String(activeUserId) || (partner.username && String(partner.username).toLowerCase() === String(activeUserId).replace(/^@+/, '').toLowerCase());
            const name = partner.displayName || partner.username || `User #${partner.id}`;
            return (
              <button
                type="button"
                key={partner.id}
                className={`inbox-item${isActive ? ' active' : ''}`}
                onClick={() => setSearchParams({ with: String(partner.username || partner.id) })}
              >
                <div className="inbox-avatar" aria-hidden="true">
                  {name.slice(0, 1).toUpperCase()}
                </div>
                <div className="inbox-meta">
                  <span className="inbox-name">{name}</span>
                  <span className="inbox-snippet">{lastMessage.messageBody || ''}</span>
                </div>
                {lastMessage.sentAt && (
                  <span className="inbox-time">
                    {new Date(lastMessage.sentAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Area */}
      {!activeUserId ? (
        <div className="empty-state" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a1a1aa' }}>
          {t('messages.select', 'Select a conversation to start messaging')}
        </div>
      ) : (
        <div className="chat-area" style={{ display: 'flex', flexDirection: 'column', background: '#09090b', height: '100%' }}>
          <div className="chat-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', background: '#18181b', borderBottom: '1px solid #27272a' }}>
            <Link to={`/u/${activeUserId}`} style={{ color: '#fff', textDecoration: 'none', fontWeight: 600 }}>
              {t('messages.userRef', `User #${activeUserId}`, { id: activeUserId })}
            </Link>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {blockedByThem && !blockedByMe ? (
                <span style={{ fontSize: '12px', color: '#fca5a5' }}>{t('messages.blockedYou', 'Blocked you')}</span>
              ) : (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={toggleBlock}
                  disabled={actionBusy}
                  style={{ padding: '4px 10px', fontSize: '12px', borderColor: blockedByMe ? '#ef4444' : '#3f3f46', color: blockedByMe ? '#ef4444' : '#fff' }}
                >
                  {blockedByMe ? t('messages.unblock', 'Unblock') : t('messages.block', 'Block')}
                </button>
              )}
              {reported ? (
                <span style={{ fontSize: '12px', color: '#f59e0b' }}>{t('messages.reported', 'Reported')}</span>
              ) : (
                <ReportForm
                  targetType="user"
                  targetId={String(activeUserId).replace(/^@+/, '')}
                  reportedUser={!/^\d+$/.test(String(activeUserId)) ? String(activeUserId).replace(/^@+/, '') : undefined}
                  reportedUserId={activeUserId}
                  variant="modal"
                  onDone={() => { setReported(true); refreshState(); }}
                />
              )}
            </div>
          </div>

          {requestStatus === 'pending' && (
            <div style={{ background: '#3b82f622', borderBottom: '1px solid #3b82f644', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#93c5fd' }}>{t('messages.incomingRequest', `Incoming message request from User #${activeUserId}. Accept to start chatting.`, { id: activeUserId })}</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn" onClick={() => respondToRequest('accept')} disabled={actionBusy} style={{ padding: '4px 12px', fontSize: '12px' }}>{t('messages.accept', 'Accept')}</button>
                <button type="button" className="btn ghost" onClick={() => respondToRequest('reject')} disabled={actionBusy} style={{ padding: '4px 12px', fontSize: '12px', color: '#ef4444' }}>{t('messages.reject', 'Reject')}</button>
              </div>
            </div>
          )}

          {requestStatus === 'rejected' && (
            <div style={{ background: '#ef444422', borderBottom: '1px solid #ef444444', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#fca5a5' }}>{t('messages.requestRejected', 'This message request was rejected.')}</span>
              <button type="button" className="btn" onClick={() => respondToRequest('accept')} disabled={actionBusy} style={{ padding: '4px 12px', fontSize: '12px' }}>{t('messages.acceptRequest', 'Accept request')}</button>
            </div>
          )}

          {requestStatus === 'blocked' && (
            <div style={{ background: '#ef444422', borderBottom: '1px solid #ef444444', padding: '12px 20px', textAlign: 'center' }}>
              <span style={{ fontSize: '13px', color: '#fca5a5' }}>
                {blockedByThem && !blockedByMe
                  ? t('messages.blockedYouCannot', 'This user has blocked you. You cannot send messages.')
                  : t('messages.youBlockedResume', 'You have blocked this user. Unblock to resume conversation.')}
              </span>
            </div>
          )}

          {requestStatus === 'accepted' && outgoingRequest && (
            <div style={{ background: '#f59e0b22', borderBottom: '1px solid #f59e0b44', padding: '8px 20px', textAlign: 'center' }}>
              <span style={{ fontSize: '12px', color: '#fcd34d' }}>{t('messages.requestSent', 'Message request sent. They need to accept before they can reply.')}</span>
            </div>
          )}

          <div className="chat-messages" style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {loading && <p className="muted" style={{ textAlign: 'center' }}>{t('loading', 'Loading...')}</p>}
            {error && <p className="err" style={{ textAlign: 'center' }}>{error}</p>}

            {!loading && messages.length === 0 && requestStatus === 'accepted' && (
              <p className="muted" style={{ textAlign: 'center', marginTop: '20px' }}>
                {t('messages.noMessages', 'No messages yet. Say hi!')}
              </p>
            )}

            {messages.map((msg) => {
              const isMe = String(msg.senderId) === String(user.id);
              return (
                <div key={msg.id} className={`message-bubble ${isMe ? 'sent' : 'received'}`} style={{ maxWidth: '70%', padding: '10px 14px', borderRadius: '8px', background: isMe ? '#3b82f6' : '#27272a', color: '#fff', alignSelf: isMe ? 'flex-end' : 'flex-start' }}>
                  <div>{msg.messageBody}</div>
                  <div className="message-time" style={{ fontSize: '10px', color: '#cbd5e1', marginTop: '4px', textAlign: 'right' }}>
                    {new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form className="chat-input-area" onSubmit={sendMessage} style={{ display: 'flex', padding: '12px 20px', background: '#18181b', borderTop: '1px solid #27272a', gap: '12px' }}>
            <input
              type="text"
              placeholder={placeholder}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={inputLocked}
              maxLength={5000}
              style={{ flex: 1, background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '10px 14px', borderRadius: '6px' }}
            />
            <button type="submit" className="btn" disabled={!content.trim() || inputLocked}>
              {t('messages.send', 'Send')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
