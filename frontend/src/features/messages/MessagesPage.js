import { useEffect, useState, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

export default function MessagesPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeUserId = searchParams.get('with'); // e.g., /messages?with=5

  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Fetch conversation when active user changes
  useEffect(() => {
    if (!activeUserId) {
      setMessages([]);
      return;
    }
    
    setLoading(true);
    setError('');
    
    // Note: Backend pagination sorts by 'sentAt' DESC by default. 
    // We will reverse the array on the frontend so the oldest messages are at the top.
    api.get(`/messages/${activeUserId}?limit=100`)
      .then(res => {
        const fetched = res.data.data.rows || [];
        setMessages(fetched.reverse());
        setTimeout(scrollToBottom, 100);
      })
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [activeUserId]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!content.trim() || !activeUserId) return;

    const msgBody = content.trim();
    setContent(''); // Clear input immediately for better UX
    setError('');

    try {
      const res = await api.post(`/messages/${activeUserId}`, { messageBody: msgBody });
      // Append the new message to the list
      setMessages(prev => [...prev, res.data.data]);
      setTimeout(scrollToBottom, 50);
    } catch (err) {
      setError(errorMessage(err));
      setContent(msgBody); // Restore text if it failed
    }
  };

  return (
    <div className="messages-container">
      {/* Sidebar (Inbox placeholder - In a full app, you'd fetch recent chats here) */}
      <div className="inbox-sidebar">
        <div className="inbox-header">{t('messages.inbox', 'Inbox')}</div>
        <div className="inbox-list">
          <div className="inbox-item" style={{ fontSize: '13px', color: 'var(--mut)', textAlign: 'center' }}>
            {activeUserId ? (
               <span>Chatting with User #{activeUserId}</span>
            ) : (
               <span>Select a user from the community to start messaging.</span>
            )}
          </div>
        </div>
      </div>

      {/* Chat Area */}
      {!activeUserId ? (
        <div className="empty-state">
          {t('messages.select', 'Select a conversation to start messaging')}
        </div>
      ) : (
        <div className="chat-area">
          <div className="chat-header">
            <Link to={`/u/${activeUserId}`} style={{ color: 'inherit', textDecoration: 'none' }}>
              User #{activeUserId}
            </Link>
          </div>

          <div className="chat-messages">
            {loading && <p className="muted" style={{ textAlign: 'center' }}>{t('loading', 'Loading...')}</p>}
            {error && <p className="err" style={{ textAlign: 'center' }}>{error}</p>}
            
            {!loading && messages.length === 0 && (
              <p className="muted" style={{ textAlign: 'center', marginTop: '20px' }}>
                {t('messages.noMessages', 'No messages yet. Say hi!')}
              </p>
            )}

            {messages.map((msg) => {
              const isMe = msg.senderId === user.id;
              return (
                <div key={msg.id} className={`message-bubble ${isMe ? 'sent' : 'received'}`}>
                  <div>{msg.messageBody}</div>
                  <div className="message-time">
                    {new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form className="chat-input-area" onSubmit={sendMessage}>
            <input 
              type="text" 
              placeholder={t('messages.typePlaceholder', 'Type a message...')} 
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={5000}
            />
            <button type="submit" disabled={!content.trim()}>
              {t('messages.send', 'Send')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}