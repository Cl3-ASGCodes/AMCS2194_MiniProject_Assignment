import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationBell, { resolveSocketUrl } from '../features/notifications/NotificationBell';

jest.mock('socket.io-client', () => ({
  __esModule: true,
  io: jest.fn(),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../api/client', () => ({
  getAccessToken: jest.fn(() => 'token'),
  errorMessage: (err) => err?.message || 'Something went wrong',
}));
jest.mock('../api/modules', () => ({
  notifications: { unreadCount: jest.fn(), list: jest.fn(), markRead: jest.fn() },
}));
jest.mock('../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { io } from 'socket.io-client';
import { getAccessToken } from '../api/client';
import { notifications } from '../api/modules';
import { useAuth } from '../auth/AuthContext';

describe('NotificationBell', () => {
  const row = { id: 9, type: 'role.granted', readAt: null, payload: { text: 'Role granted' } };
  let handlers;
  let disconnect;

  afterEach(() => {
    delete process.env.REACT_APP_SOCKET_URL;
    delete process.env.REACT_APP_API_URL;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.REACT_APP_SOCKET_URL;
    delete process.env.REACT_APP_API_URL;
    handlers = {};
    disconnect = jest.fn();
    io.mockImplementation(() => ({
      on: jest.fn((event, handler) => { handlers[event] = handler; }),
      disconnect,
    }));
    getAccessToken.mockReturnValue('token');
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    notifications.unreadCount.mockResolvedValue({ data: { count: 2 } });
    notifications.list.mockResolvedValue({ data: [row], meta: { total: 1 } });
    notifications.markRead.mockResolvedValue({ data: {} });
  });

  it('loads the count and list from the module and marks notifications read', async () => {
    render(<NotificationBell />);
    expect(await screen.findByText('2')).toBeTruthy();
    expect(notifications.unreadCount).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledWith(expect.objectContaining({ auth: expect.any(Function) }));

    const auth = io.mock.calls[0][0].auth;
    const callback = jest.fn();
    auth(callback);
    expect(callback).toHaveBeenCalledWith({ token: 'token' });

    fireEvent.click(screen.getByLabelText('notifications.title'));
    expect(await screen.findByText('Role granted')).toBeTruthy();
    expect(notifications.list).toHaveBeenCalledWith({ limit: 10 });

    fireEvent.click(screen.getByText('notifications.markRead'));
    await waitFor(() => expect(notifications.markRead).toHaveBeenCalledWith({}));
    await waitFor(() => expect(screen.queryByText('2')).toBeNull());
  });

  it('applies socket events once and disconnects on unmount', async () => {
    const { unmount } = render(<NotificationBell />);
    expect(await screen.findByText('2')).toBeTruthy();
    expect(typeof handlers.notification).toBe('function');

    act(() => {
      handlers.notification({ id: 10, type: 'dev.smoke', readAt: null, payload: { text: 'Socket note' } });
      handlers.notification({ id: 10, type: 'dev.smoke', readAt: null, payload: { text: 'Socket note' } });
    });

    fireEvent.click(screen.getByLabelText('notifications.title'));
    await waitFor(() => expect(notifications.list).toHaveBeenCalledTimes(1));
    expect(screen.getAllByText('Socket note').length).toBe(1);
    expect(screen.getByText('3')).toBeTruthy();

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('shows loading, empty and error states', async () => {
    let resolveList;
    notifications.list.mockReturnValueOnce(new Promise((resolve) => { resolveList = resolve; }));
    render(<NotificationBell />);
    await screen.findByText('2');

    fireEvent.click(screen.getByLabelText('notifications.title'));
    expect(screen.getByText('common.loading')).toBeTruthy();
    await act(async () => { resolveList({ data: [] }); });
    expect(await screen.findByText('notifications.empty')).toBeTruthy();

    notifications.list.mockRejectedValueOnce(new Error('list failed'));
    fireEvent.click(screen.getByLabelText('notifications.title'));
    fireEvent.click(screen.getByLabelText('notifications.title'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('list failed')).toBeTruthy();
    expect(screen.queryByText('notifications.empty')).toBeNull();
  });

  it('keeps the unread count when marking read fails', async () => {
    notifications.markRead.mockRejectedValueOnce(new Error('read failed'));
    render(<NotificationBell />);
    await screen.findByText('2');
    fireEvent.click(screen.getByLabelText('notifications.title'));
    await screen.findByText('Role granted');

    fireEvent.click(screen.getByText('notifications.markRead'));
    expect(await screen.findByText('read failed')).toBeTruthy();
    expect(notifications.markRead).toHaveBeenCalledWith({});
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('connects to REACT_APP_SOCKET_URL when configured', async () => {
    process.env.REACT_APP_SOCKET_URL = 'http://ec2.example:5000';
    render(<NotificationBell />);
    await screen.findByText('2');
    expect(io).toHaveBeenCalledWith(
      'http://ec2.example:5000',
      expect.objectContaining({ auth: expect.any(Function) }),
    );
  });

  it('derives the socket origin from an absolute API URL', () => {
    process.env.REACT_APP_API_URL = 'http://ec2.example:5000/api/v1';
    expect(resolveSocketUrl()).toBe('http://ec2.example:5000');
  });

  it('prefers the explicit socket URL over the API origin', () => {
    process.env.REACT_APP_SOCKET_URL = 'http://socket.example:5000';
    process.env.REACT_APP_API_URL = 'http://api.example/api/v1';
    expect(resolveSocketUrl()).toBe('http://socket.example:5000');
  });
});
