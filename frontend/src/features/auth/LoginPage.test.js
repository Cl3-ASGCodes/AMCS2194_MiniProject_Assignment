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

    fireEvent.change(screen.getByLabelText('username'), { target: { value: 'new_user1' } });
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.registerBtn' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('try again'));
    expect(register).toHaveBeenCalledWith({ username: 'new_user1', email: 'new@example.com', password: 'password123', language: 'en' });
  });

  it('prompts for each unfulfilled registration field and does not submit', async () => {
    const register = jest.fn(() => Promise.resolve());
    useAuth.mockReturnValue({ register });
    render(router(<RegisterPage />));

    fireEvent.click(screen.getByRole('button', { name: 'auth.registerBtn' }));

    expect(await screen.findByText('auth.usernameRequired')).toBeTruthy();
    expect(screen.getByText('auth.emailRequired')).toBeTruthy();
    expect(screen.getByText('auth.passwordRequired')).toBeTruthy();
    expect(screen.getByText('auth.fixRegistrationErrors')).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
    expect(document.activeElement.id).toBe('register-username');
  });

  it('prompts for invalid registration values and clears fixed fields', async () => {
    const register = jest.fn(() => Promise.resolve());
    useAuth.mockReturnValue({ register });
    render(router(<RegisterPage />));

    fireEvent.change(screen.getByLabelText('username'), { target: { value: 'a!' } });
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.registerBtn' }));

    expect(await screen.findByText('auth.usernameInvalid')).toBeTruthy();
    expect(screen.getByText('auth.emailInvalid')).toBeTruthy();
    expect(screen.getByText('auth.passwordShort')).toBeTruthy();
    expect(register).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('username'), { target: { value: 'good_user1' } });
    await waitFor(() => expect(screen.queryByText('auth.usernameInvalid')).toBeNull());

    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'good@example.com' } });
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'password123' } });
    await waitFor(() => expect(screen.queryByText('auth.fixRegistrationErrors')).toBeNull());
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

  it('does not render development tools on the login page', () => {
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    render(router(<LoginPage />));
    expect(screen.queryByTestId('dev-login')).toBeNull();
  });
});
