import { fireEvent, render, screen } from '@testing-library/react';
import NotificationBell from './NotificationBell';

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({ on: jest.fn(), disconnect: jest.fn() })),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, options) => options?.defaultValue || key }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.message || 'error',
  getAccessToken: jest.fn(() => 'token'),
}));
jest.mock('../../api/modules', () => ({
  notifications: { unreadCount: jest.fn(), list: jest.fn(), markRead: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { io } from 'socket.io-client';
import { notifications } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('NotificationBell', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    io.mockReturnValue({ on: jest.fn(), disconnect: jest.fn() });
    useAuth.mockReturnValue({ user: { id: 7 } });
    notifications.unreadCount.mockResolvedValue({ data: { count: 1 } });
    notifications.list.mockResolvedValue({ data: [] });
  });

  it('shows localized notice text and action details for violation notifications', async () => {
    notifications.list.mockResolvedValue({
      data: [{
        id: 3,
        type: 'violation.confirmed',
        payload: { text: 'You have 3 confirmed violations. Action taken: account banned.' },
      }],
    });
    render(<NotificationBell />);

    fireEvent.click(await screen.findByRole('button', { name: 'notifications.title' }));

    expect(await screen.findByText('You have 3 confirmed violations. Action taken: account banned.')).toBeTruthy();
    expect(screen.getByText('violation.confirmed')).toBeTruthy();
  });

  it('falls back to a translated summary when a violation notice has no text', async () => {
    notifications.list.mockResolvedValue({
      data: [{ id: 4, type: 'violation.confirmed', payload: { count: 2, actionTaken: 'warning' } }],
    });
    render(<NotificationBell />);

    fireEvent.click(await screen.findByRole('button', { name: 'notifications.title' }));

    expect(await screen.findByText('notifications.violationFallback')).toBeTruthy();
  });
});
