import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';
import ForgotPasswordPage from './ForgotPasswordPage';
import ResetPasswordPage from './ResetPasswordPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en', resolvedLanguage: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: jest.fn((err) => err.message),
  fieldErrors: jest.fn(() => ({})),
  setDevBypass: jest.fn(),
}));
jest.mock('../../api/modules', () => ({
  auth: { forgotPassword: jest.fn(), resetPassword: jest.fn() },
  dev: { token: jest.fn() },
  users: { updateSettings: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  ROLE_LABELS: { user: 'roles.user', creator: 'roles.creator', moderator: 'roles.moderator', admin: 'roles.admin' },
  useAuth: jest.fn(),
}));

import { errorMessage, fieldErrors } from '../../api/client';
import { auth } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

const router = (children, entry = '/') => (
  <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    {children}
  </MemoryRouter>
);

describe('authentication form feedback', () => {
  const originalFlag = process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    errorMessage.mockImplementation((err) => err.message);
    fieldErrors.mockImplementation(() => ({}));
    useAuth.mockReturnValue({ login: jest.fn(), register: jest.fn() });
  });

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    else process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = originalFlag;
  });

  it('shows login field errors and a busy submit', async () => {
    let rejectLogin;
    const pending = new Promise((_, reject) => { rejectLogin = reject; });
    const login = jest.fn(() => pending);
    useAuth.mockReturnValue({ login });
    fieldErrors.mockReturnValue({ password: 'bad password' });
    render(router(<LoginPage />));

    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.loginBtn' }));
    expect(screen.getByRole('button', { name: 'auth.loginBtn' }).disabled).toBe(true);
    rejectLogin(new Error('bad login'));
    await waitFor(() => expect(screen.getByText('bad password')).toBeTruthy());
  });

  it('shows a registration form alert', async () => {
    const register = jest.fn(() => Promise.reject(new Error('try again')));
    useAuth.mockReturnValue({ register });
    render(router(<RegisterPage />));

    fireEvent.click(screen.getByRole('button', { name: 'auth.registerBtn' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('try again'));
    expect(register).toHaveBeenCalled();
  });

  it('reports forgot-password errors and maps the email field', async () => {
    auth.forgotPassword.mockRejectedValueOnce(new Error('no such email'));
    fieldErrors.mockReturnValue({ email: 'invalid email' });
    render(router(<ForgotPasswordPage />));

    fireEvent.click(screen.getByRole('button', { name: 'auth.sendLink' }));
    await waitFor(() => expect(screen.getByText('invalid email')).toBeTruthy());
    expect(auth.forgotPassword).toHaveBeenCalled();
  });

  it('reports reset-password field errors', async () => {
    auth.resetPassword.mockRejectedValueOnce(new Error('invalid token'));
    fieldErrors.mockReturnValue({ token: 'expired token' });
    render(router(<ResetPasswordPage />, '/reset-password?token=expired'));

    fireEvent.click(screen.getByRole('button', { name: 'auth.resetBtn' }));
    await waitFor(() => expect(screen.getByText('expired token')).toBeTruthy());
    expect(auth.resetPassword).toHaveBeenCalledWith({ token: 'expired', password: '' });
  });

  it('hides dev login when the flag is disabled', () => {
    render(router(<LoginPage />));
    expect(screen.queryByTestId('dev-login')).toBeNull();
  });

  it('renders dev login inside the login card when enabled', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    render(router(<LoginPage />));

    const devLogin = screen.getByTestId('dev-login');
    expect(devLogin.closest('form.card.narrow')).toBeTruthy();
  });

  it('keeps dev login available to signed-in users', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useAuth.mockReturnValue({
      login: jest.fn(),
      register: jest.fn(),
      user: { roles: ['user'] },
      applySession: jest.fn(),
      reloadUser: jest.fn(),
    });
    render(router(<LoginPage />));

    expect(screen.getByTestId('dev-login')).toBeTruthy();
    expect(screen.getByText(/dev\.currentRoles/)).toBeTruthy();
  });
});
