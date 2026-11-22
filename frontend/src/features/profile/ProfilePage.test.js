import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfilePage from './ProfilePage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'Something went wrong',
  fieldErrors: (err) => Object.fromEntries((err?.response?.data?.error?.details || []).map((d) => [d.path[d.path.length - 1], d.message])),
}));
jest.mock('../../api/modules', () => ({
  users: { updateMe: jest.fn(), updateAvatar: jest.fn() },
  uploads: { presign: jest.fn() },
  moderation: { myViolations: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  useAuth: jest.fn(),
}));

import { moderation, uploads, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('ProfilePage', () => {
  const user = { id: 1, username: 'alice', email: 'alice@example.com', role: 'user', displayName: '', bio: '' };
  let setUser;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    setUser = jest.fn();
    useAuth.mockReturnValue({ user, setUser });
    users.updateMe.mockResolvedValue({ data: { ...user, displayName: 'Alice' } });
    users.updateAvatar.mockResolvedValue({ data: { ...user, avatarUrl: 'https://cdn/avatar.png' } });
    uploads.presign.mockResolvedValue({
      data: { key: 'avatar/1/a.png', uploadUrl: 'https://storage/upload', method: 'PUT', headers: { 'Content-Type': 'image/png' } },
    });
    moderation.myViolations.mockReturnValue(new Promise(() => {}));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => { global.fetch = originalFetch; });

  it('renders without a username and keeps the save button usable', () => {
    useAuth.mockReturnValue({ user: { ...user, username: undefined }, setUser });
    const { container } = render(<ProfilePage />);
    expect(screen.getByText('@')).toBeTruthy();
    expect(container.querySelector('.avatar')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'save' })).toBeTruthy();
  });

  it('saves the profile from the wrapper envelope and reports success', async () => {
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText('profile.displayName'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(users.updateMe).toHaveBeenCalledWith({ displayName: 'Alice', bio: '' }));
    expect(setUser).toHaveBeenCalledWith({ ...user, displayName: 'Alice' });
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText('saved')).toBeTruthy();
  });

  it('shows field and form errors from a failed save', async () => {
    users.updateMe.mockRejectedValueOnce({
      response: { data: { error: { message: 'save failed', details: [{ path: ['displayName'], message: 'too short' }] } } },
    });
    render(<ProfilePage />);
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('save failed')).toBeTruthy();
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(screen.getByText('too short')).toBeTruthy();
  });

  it('presigns, uploads to storage, then updates the avatar', async () => {
    const { container } = render(<ProfilePage />);
    const input = container.querySelector('input[type="file"]');
    const avatar = new File(['bytes'], 'a.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [avatar] } });

    await waitFor(() => expect(uploads.presign).toHaveBeenCalledWith({ kind: 'avatar', contentType: 'image/png', size: avatar.size }));
    expect(global.fetch).toHaveBeenCalledWith('https://storage/upload', {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: avatar,
    });
    await waitFor(() => expect(users.updateAvatar).toHaveBeenCalledWith({ key: 'avatar/1/a.png' }));
    expect(setUser).toHaveBeenCalledWith({ ...user, avatarUrl: 'https://cdn/avatar.png' });
    expect(await screen.findByText('saved')).toBeTruthy();
  });

  it('reports a storage failure without updating the avatar', async () => {
    global.fetch.mockResolvedValueOnce({ ok: false, status: 500 });
    const { container } = render(<ProfilePage />);
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(['bytes'], 'a.png', { type: 'image/png' })] },
    });

    expect(await screen.findByText('Storage returned 500')).toBeTruthy();
    expect(users.updateAvatar).not.toHaveBeenCalled();
    expect(inputValue(container)).toBe('');
  });

  it('shows a violation notice with the latest action taken', async () => {
    moderation.myViolations.mockResolvedValue({
      data: {
        count: 3,
        recent: 3,
        accountStatus: 'banned',
        latest: { id: 8, category: 'copyright', actionTaken: 'ban', confirmedAt: '2026-01-01T00:00:00Z' },
      },
    });
    render(<ProfilePage />);

    expect(await screen.findByText('profile.violationTitle')).toBeTruthy();
    expect(screen.getByText('profile.violationText')).toBeTruthy();
    expect(screen.getByText('profile.violationAction')).toBeTruthy();
  });
});

const inputValue = (container) => container.querySelector('input[type="file"]').value;
