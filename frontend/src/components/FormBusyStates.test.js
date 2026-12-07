import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForgotPasswordPage from '../features/auth/ForgotPasswordPage';
import ResetPasswordPage from '../features/auth/ResetPasswordPage';
import VerifyBanner from './VerifyBanner';
import TutorialBanner from './TutorialBanner';
import LanguageSwitcher from './LanguageSwitcher';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en', resolvedLanguage: 'en', changeLanguage: jest.fn() },
  }),
}));
jest.mock('../i18n', () => ({ LANGUAGES: [['en', 'English'], ['ms', 'Bahasa Melayu']] }));
jest.mock('../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
jest.mock('../api/modules', () => ({
  auth: {
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
    resendVerification: jest.fn(),
    verifyEmail: jest.fn(),
  },
  users: { updateSettings: jest.fn() },
}));
jest.mock('../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { auth, users } from '../api/modules';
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
    auth.forgotPassword.mockReturnValue(pending.promise);
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ForgotPasswordPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'user@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendLink' }));
    expect(screen.getByRole('button', { name: 'common.sending' }).disabled).toBe(true);

    pending.resolve({});
    await waitFor(() => expect(screen.getByText('auth.linkSent')).toBeTruthy());
    expect(auth.forgotPassword).toHaveBeenCalledWith({ email: 'user@example.test' });
  });

  it('disables the reset-password submit while sending', async () => {
    const pending = deferred();
    auth.resetPassword.mockReturnValue(pending.promise);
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
    expect(auth.resetPassword).toHaveBeenCalledWith({ token: 'abc', password: 'password123' });
  });

  it('disables verification resend while sending', async () => {
    const pending = deferred();
    auth.resendVerification.mockReturnValue(pending.promise);
    render(<VerifyBanner />);

    fireEvent.click(screen.getByRole('button', { name: 'auth.resend' }));
    expect(screen.getByRole('button', { name: 'common.sending' }).disabled).toBe(true);

    pending.resolve({});
    await waitFor(() => expect(screen.getByText('auth.resent')).toBeTruthy());
  });
});

describe('settings update feedback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({
      user: { id: 1, roles: ['user'], accountStatus: 'active', tutorialDismissed: false },
      setUser: jest.fn(),
    });
  });

  it('saves the tutorial dismissal and reports failures', async () => {
    const { setUser } = useAuth();
    users.updateSettings.mockResolvedValueOnce({ data: { id: 1, tutorialDismissed: true } });
    const first = render(<TutorialBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    fireEvent.click(screen.getByRole('button', { name: 'skip' }));
    await waitFor(() => expect(users.updateSettings).toHaveBeenCalledWith({ tutorialDismissed: true }));
    await waitFor(() => expect(setUser).toHaveBeenCalledWith({ id: 1, tutorialDismissed: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    first.unmount();

    users.updateSettings.mockRejectedValueOnce(new Error('failed'));
    render(<TutorialBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    fireEvent.click(screen.getByRole('button', { name: 'skip' }));
    await waitFor(() => expect(screen.getByText('common.error')).toBeTruthy());
  });

  it('closes the tutorial overlay when focus leaves it', () => {
    render(<TutorialBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.focusOut(dialog, { relatedTarget: document.body });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the tutorial overlay open when focus stays inside it', () => {
    render(<TutorialBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    const dialog = screen.getByRole('dialog');
    const inside = screen.getAllByRole('button', { name: 'common.close' })[0];
    fireEvent.focusOut(dialog, { relatedTarget: inside });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes the tutorial overlay on Escape and backdrop clicks', () => {
    render(<TutorialBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'ux.tourTitle' }));
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('saves the language preference and reports failures', async () => {
    const { setUser } = useAuth();
    users.updateSettings.mockResolvedValueOnce({ data: { id: 1, language: 'ms' } });
    render(<LanguageSwitcher />);
    fireEvent.change(screen.getByRole('combobox', { name: 'language' }), { target: { value: 'ms' } });
    await waitFor(() => expect(users.updateSettings).toHaveBeenCalledWith({ language: 'ms' }));
    await waitFor(() => expect(setUser).toHaveBeenCalledWith({ id: 1, language: 'ms' }));

    users.updateSettings.mockRejectedValueOnce(new Error('failed'));
    render(<LanguageSwitcher />);
    fireEvent.change(screen.getAllByRole('combobox', { name: 'language' })[1], { target: { value: 'zh' } });
    await waitFor(() => expect(screen.getByText('common.error')).toBeTruthy());
  });
});
