import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForgotPasswordPage from '../features/auth/ForgotPasswordPage';
import ResetPasswordPage from '../features/auth/ResetPasswordPage';
import VerifyBanner from './VerifyBanner';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../api/client', () => ({
  __esModule: true,
  default: { post: jest.fn() },
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import api from '../api/client';
import { useAuth } from '../auth/AuthContext';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

describe('authentication form busy states', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ user: { id: 1, roles: ['user'], accountStatus: 'pending' } });
  });

  it('disables the forgot-password submit while sending', async () => {
    const pending = deferred();
    api.post.mockReturnValue(pending.promise);
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ForgotPasswordPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'user@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendLink' }));
    expect(screen.getByRole('button', { name: 'common.sending' }).disabled).toBe(true);

    pending.resolve({});
    await waitFor(() => expect(screen.getByText('auth.linkSent')).toBeTruthy());
  });

  it('disables the reset-password submit while sending', async () => {
    const pending = deferred();
    api.post.mockReturnValue(pending.promise);
    render(
      <MemoryRouter initialEntries={['/reset-password?token=abc']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('auth.newPassword'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.resetBtn' }));
    expect(screen.getByRole('button', { name: 'common.sending' }).disabled).toBe(true);

    pending.resolve({});
    await waitFor(() => expect(screen.getByText('auth.resetDone')).toBeTruthy());
  });

  it('disables verification resend while sending', async () => {
    const pending = deferred();
    api.post.mockReturnValue(pending.promise);
    render(<VerifyBanner />);

    fireEvent.click(screen.getByRole('button', { name: 'auth.resend' }));
    expect(screen.getByRole('button', { name: 'common.sending' }).disabled).toBe(true);

    pending.resolve({});
    await waitFor(() => expect(screen.getByText('auth.resent')).toBeTruthy());
  });
});
