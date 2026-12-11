import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MessagesPage from './MessagesPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
  errorMessage: (err) => err.message,
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

const message = (overrides = {}) => ({
  id: 10,
  senderId: 2,
  receiverId: 1,
  messageBody: 'Hello there',
  sentAt: '2026-12-09T01:00:00.000Z',
  ...overrides,
});

const conversationResponse = (rows = [message()]) => ({
  data: { rows, meta: { page: 1, limit: 100, total: rows.length, hasMore: false } },
});

const stateResponse = (state = {}) => ({
  data: { data: { status: 'accepted', reportedByMe: false, ...state } },
});

const conversationsResponse = (rows = []) => ({
  data: { rows, meta: { page: 1, limit: 50, total: rows.length, hasMore: false } },
});

const renderPage = (entry = '/messages?with=2') => render(
  <MemoryRouter initialEntries={[entry]}>
    <MessagesPage />
  </MemoryRouter>,
);

describe('MessagesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 1, username: 'me' } });
    Element.prototype.scrollIntoView = jest.fn();
    api.get.mockImplementation((url) => {
      if (url === '/messages') return Promise.resolve(conversationsResponse());
      if (url.endsWith('/state')) return Promise.resolve(stateResponse());
      return Promise.resolve(conversationResponse());
    });
  });

  it('renders persisted conversation rows from the paginated response', async () => {
    renderPage();

    expect(await screen.findByText('Hello there')).toBeTruthy();
    expect(screen.queryByText('No messages yet. Say hi!')).toBeNull();
    expect(api.get).toHaveBeenCalledWith('/messages/2?limit=100');
    expect(api.get).toHaveBeenCalledWith('/messages/2/state');
  });

  it('appends a newly sent message so the history stays in sync', async () => {
    api.post.mockResolvedValue({
      data: { data: message({ id: 11, senderId: 1, receiverId: 2, messageBody: 'Hi back' }) },
    });

    renderPage();
    await screen.findByText('Hello there');

    fireEvent.change(screen.getByPlaceholderText('Type a message...'), { target: { value: 'Hi back' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/messages/2', { messageBody: 'Hi back' }));
    expect(await screen.findByText('Hi back')).toBeTruthy();
  });

  it('lists conversation sessions in the sidebar and opens one on click', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/messages') {
        return Promise.resolve(conversationsResponse([{
          partner: { id: 2, username: 'bob', displayName: 'Bob' },
          lastMessage: message({ id: 9, messageBody: 'See you soon' }),
        }]));
      }
      if (url.endsWith('/state')) return Promise.resolve(stateResponse());
      return Promise.resolve(conversationResponse());
    });

    renderPage('/messages');

    expect(await screen.findByText('Bob')).toBeTruthy();
    expect(screen.getByText('See you soon')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Bob/ }));

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/messages/bob?limit=100'));
    expect(api.get).toHaveBeenCalledWith('/messages/bob/state');
    expect(await screen.findByText('Hello there')).toBeTruthy();
  });

  it('loads a persisted pending request and accepts it in the backend', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/messages') return Promise.resolve(conversationsResponse());
      if (url.endsWith('/state')) return Promise.resolve(stateResponse({ status: 'pending', incomingRequest: true }));
      return Promise.resolve(conversationResponse());
    });
    api.post.mockResolvedValue({ data: { data: { status: 'accepted' } } });

    renderPage();

    expect(await screen.findByText(/Incoming message request/)).toBeTruthy();
    expect(screen.getByPlaceholderText('Accept the message request to reply.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/messages/2/request', { action: 'accept' }));
    expect(await screen.findByPlaceholderText('Type a message...')).toBeTruthy();
  });

  it('persists a block through the backend and reflects the new state', async () => {
    api.post.mockResolvedValue({
      data: { data: { status: 'blocked', blockedByMe: true, blockedByThem: false } },
    });

    renderPage();
    await screen.findByText('Hello there');

    fireEvent.click(screen.getByRole('button', { name: 'Block' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/messages/2/block'));
    expect(await screen.findByText(/You have blocked this user/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unblock' })).toBeTruthy();
  });
});
