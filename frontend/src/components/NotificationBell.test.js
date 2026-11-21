import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationBell from '../features/notifications/NotificationBell';

jest.mock('socket.io-client', () => ({
  __esModule: true,
  io: jest.fn(() => ({ on: jest.fn(), disconnect: jest.fn() })),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  getAccessToken: jest.fn(() => 'token'),
}));
jest.mock('../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { io } from 'socket.io-client';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

describe('NotificationBell', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    io.mockReturnValue({ on: jest.fn(), disconnect: jest.fn() });
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'active' } });
    api.get.mockImplementation((url) => {
      if (url.includes('unread-count')) return Promise.resolve({ data: { data: { count: 2 } } });
      return Promise.resolve({ data: { data: [{ id: 9, type: 'role.granted', readAt: null, payload: { text: 'Role granted' } }] } });
    });
    api.post.mockResolvedValue({});
  });

  it('loads the count and list, then marks notifications read', async () => {
    render(<NotificationBell />);
    expect(await screen.findByText('2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('notifications.title'));
    expect(await screen.findByText('Role granted')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/notifications?limit=10');

    fireEvent.click(screen.getByText('notifications.markRead'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/notifications/read', {}));
    await waitFor(() => expect(screen.queryByText('2')).toBeNull());
  });
});
