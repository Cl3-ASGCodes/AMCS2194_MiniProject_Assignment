import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SettingsPage from './SettingsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { changeLanguage: jest.fn() } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'Something went wrong',
  fieldErrors: (err) => Object.fromEntries((err?.response?.data?.error?.details || []).map((d) => [d.path[d.path.length - 1], d.message])),
}));
jest.mock('../../api/modules', () => ({
  users: { updateSettings: jest.fn(), updateMe: jest.fn(), changePassword: jest.fn(), deleteAccount: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));
jest.mock('../../i18n', () => ({
  LANGUAGES: [['en', 'English'], ['ms', 'Melayu']],
}));

import { users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('SettingsPage', () => {
  const user = { id: 1, username: 'alice', language: 'en', country: '', birthDate: '', tutorialDismissed: false };
  let setUser;
  let applySession;
  let assign;
  const originalLocation = window.location;

  beforeEach(() => {
    jest.clearAllMocks();
    setUser = jest.fn();
    applySession = jest.fn();
    useAuth.mockReturnValue({ user, setUser, applySession });
    users.updateSettings.mockResolvedValue({ data: { ...user, language: 'ms' } });
    users.updateMe.mockResolvedValue({ data: { ...user, language: 'ms' } });
    users.changePassword.mockResolvedValue({ data: { accessToken: 'next', user } });
    users.deleteAccount.mockResolvedValue({ data: {} });
    assign = jest.fn();
    Object.defineProperty(window, 'location', { configurable: true, value: { assign } });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('saves settings from the wrapper envelope and changes the language', async () => {
    const { container } = render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText('language'), { target: { value: 'ms' } });
    fireEvent.change(screen.getByLabelText('profile.country'), { target: { value: 'MY' } });
    fireEvent.change(screen.getByLabelText('profile.birthDate'), { target: { value: '2000-01-02' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'save' })[0]);

    await waitFor(() => expect(users.updateSettings).toHaveBeenCalledWith({
      language: 'ms', tutorialDismissed: false, country: 'MY', birthDate: '2000-01-02',
    }));
    expect(setUser).toHaveBeenCalledWith({ ...user, language: 'ms' });
    expect(await screen.findByText('saved')).toBeTruthy();
    expect(container.querySelector('.check input').checked).toBe(false);
  });

  it('shows field errors from a failed settings save', async () => {
    users.updateSettings.mockRejectedValueOnce({
      response: { data: { error: { message: 'settings failed', details: [{ path: ['country'], message: 'bad country' }] } } },
    });
    render(<SettingsPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'save' })[0]);

    expect(await screen.findByText('settings failed')).toBeTruthy();
    expect(screen.getByText('bad country')).toBeTruthy();
  });

  it('changes the password through the module and applies the new session', async () => {
    render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'oldpass' } });
    fireEvent.change(screen.getByLabelText('auth.newPassword'), { target: { value: 'newpass123' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'save' })[1]);

    await waitFor(() => expect(users.changePassword).toHaveBeenCalledWith({ currentPassword: 'oldpass', newPassword: 'newpass123' }));
    expect(applySession).toHaveBeenCalledWith({ accessToken: 'next', user });
    await waitFor(() => expect(screen.getByLabelText('password').value).toBe(''));
    expect(await screen.findByText('saved')).toBeTruthy();
  });

  it('requires confirmation and deletes the account with the password', async () => {
    render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText('profile.confirmPassword'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'profile.deleteBtn' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));

    await waitFor(() => expect(users.deleteAccount).toHaveBeenCalledWith({ password: 'secret' }));
    expect(assign).toHaveBeenCalledWith('/');
  });

  it('keeps the session when deletion is cancelled or rejected', async () => {
    const view = render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText('profile.confirmPassword'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'profile.deleteBtn' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(users.deleteAccount).not.toHaveBeenCalled();

    users.deleteAccount.mockRejectedValueOnce(new Error('wrong password'));
    fireEvent.click(screen.getByRole('button', { name: 'profile.deleteBtn' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));
    expect(await screen.findByText('wrong password')).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
    expect(view.container.querySelector('.danger')).toBeTruthy();
  });
});
