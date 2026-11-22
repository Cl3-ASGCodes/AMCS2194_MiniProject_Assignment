import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VerifyEmailPage from './VerifyEmailPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en', resolvedLanguage: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: jest.fn((err) => err.message),
}));
jest.mock('../../api/modules', () => ({
  auth: { verifyEmail: jest.fn(), resendVerification: jest.fn() },
  users: { updateSettings: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { errorMessage } from '../../api/client';
import { auth } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

const router = (entry) => (
  <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <VerifyEmailPage />
  </MemoryRouter>
);

describe('email verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    errorMessage.mockImplementation((err) => err.message);
    useAuth.mockReturnValue({ status: 'anon', reloadUser: jest.fn() });
  });

  it('verifies once under StrictMode and reloads an authenticated session', async () => {
    const reloadUser = jest.fn().mockResolvedValue({});
    useAuth.mockReturnValue({ status: 'authed', reloadUser });
    auth.verifyEmail.mockResolvedValue({});
    render(<StrictMode>{router('/verify-email?token=abc')}</StrictMode>);

    await waitFor(() => expect(auth.verifyEmail).toHaveBeenCalledTimes(1));
    expect(auth.verifyEmail).toHaveBeenCalledWith({ token: 'abc' });
    await waitFor(() => expect(reloadUser).toHaveBeenCalledTimes(1));
    expect((await screen.findByRole('status')).textContent).toBe('auth.verified');
  });

  it('offers an explicit retry after a failure', async () => {
    auth.verifyEmail.mockRejectedValueOnce(new Error('bad token')).mockResolvedValueOnce({});
    render(router('/verify-email?token=abc'));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('bad token'));
    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }));
    await waitFor(() => expect(auth.verifyEmail).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('auth.verified'));
  });

  it('does not post an empty token', async () => {
    render(router('/verify-email'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('auth.verifyFailed'));
    expect(auth.verifyEmail).not.toHaveBeenCalled();
  });
});
