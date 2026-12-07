import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from './ProfilePage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: jest.fn(),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'Something went wrong',
  errorCode: (err) => err?.response?.data?.error?.code,
  fieldErrors: (err) => Object.fromEntries((err?.response?.data?.error?.details || []).map((d) => [d.path[d.path.length - 1], d.message])),
}));
jest.mock('../../api/modules', () => ({
  users: { getByUsername: jest.fn(), updateMe: jest.fn(), updateSettings: jest.fn(), updateAvatar: jest.fn() },
  uploads: { presign: jest.fn() },
  moderation: { myViolations: jest.fn() },
  creators: { access: jest.fn(), posts: jest.fn() },
  tiers: { list: jest.fn() },
  items: { list: jest.fn() },
  subscriptions: { create: jest.fn() },
  purchases: { quote: jest.fn(), mine: jest.fn() },
  engagement: { follow: jest.fn(), unfollow: jest.fn() },
  skins: { list: jest.fn(), apply: jest.fn(), reset: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasRole: (user, role) => (user?.roles || []).includes(role),
  useAuth: jest.fn(),
}));
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: jest.fn() }) }));
jest.mock('../marketplace/TipModal', () => () => null);

import { creators, items, moderation, purchases, skins, tiers, uploads, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';
import { useParams } from 'react-router-dom';

describe('ProfilePage', () => {
  const user = { id: 1, username: 'alice', email: 'alice@example.com', role: 'user', displayName: '', bio: '', country: '', birthDate: '', accountStatus: 'active' };
  const profile = { ...user, displayName: 'Alice Art', bio: 'Creator bio', roles: ['creator'] };
  let setUser;
  let reloadUser;
  const originalFetch = global.fetch;

  const renderPage = () => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ProfilePage />
    </MemoryRouter>,
  );

  const openEditor = async () => {
    renderPage();
    const invoker = await screen.findByRole('button', { name: 'profile.editProfile' });
    invoker.focus();
    fireEvent.click(invoker);
    await screen.findByRole('dialog');
    return invoker;
  };

  const skinCard = (name) => Array.from(document.querySelectorAll('.skin-card')).find((card) => card.textContent.includes(name));

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    setUser = jest.fn();
    reloadUser = jest.fn().mockResolvedValue(undefined);
    useParams.mockReturnValue({ username: 'alice' });
    useAuth.mockReturnValue({ user, setUser, reloadUser });
    users.getByUsername.mockResolvedValue({ data: profile });
    users.updateMe.mockImplementation(async (body) => ({ data: { ...profile, ...body } }));
    users.updateSettings.mockImplementation(async (body) => ({ data: body }));
    users.updateAvatar.mockResolvedValue({ data: { ...profile, avatarUrl: 'https://cdn/avatar.png' } });
    uploads.presign.mockResolvedValue({
      data: { key: 'avatar/1/a.png', uploadUrl: 'https://storage/upload', method: 'PUT', headers: { 'Content-Type': 'image/png' } },
    });
    moderation.myViolations.mockReturnValue(new Promise(() => {}));
    creators.access.mockResolvedValue({ data: { creatorId: 1, following: false, followerCount: 0, tiers: [] } });
    creators.posts.mockResolvedValue({ data: [], meta: { total: 0 } });
    tiers.list.mockResolvedValue({ data: [], meta: { total: 0 } });
    items.list.mockResolvedValue({ data: [], meta: { total: 0 } });
    skins.list.mockResolvedValue({
      data: [
        { id: 11, itemName: 'Dark', price: 0 },
        { id: 12, itemName: 'Neon', price: 15 },
      ],
      meta: { page: 1, limit: 20, total: 2, hasMore: false },
    });
    purchases.mine.mockResolvedValue({ data: [{ itemId: 11, paymentStatus: 'paid' }] });
    skins.apply.mockResolvedValue({});
    skins.reset.mockResolvedValue({});
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => { global.fetch = originalFetch; });

  it('renders the full profile with self actions and advanced settings link', async () => {
    creators.posts.mockResolvedValueOnce({ data: [{ id: 3, authorId: 1, postContent: 'hello post' }], meta: { total: 1 } });
    renderPage();
    expect(await screen.findByText('Alice Art')).toBeTruthy();
    expect(await screen.findByText('hello post')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'profile.editProfile' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'nav.settings' }).getAttribute('href')).toBe('/settings');
    expect(screen.queryByRole('button', { name: 'social.sendTip' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'social.follow' })).toBeNull();
  });

  it('opens the editor in a dialog that closes on outside click and restores focus', async () => {
    const invoker = await openEditor();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.mouseDown(document.querySelector('.modal-backdrop'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(invoker);
  });

  it('closes the editor on Escape', async () => {
    await openEditor();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('saves only profile fields and leaves settings fields untouched', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText('profile.displayName'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(users.updateMe).toHaveBeenCalledWith({ displayName: 'Alice', bio: '' }));
    expect(users.updateSettings).not.toHaveBeenCalled();
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ displayName: 'Alice' }));
    expect(await screen.findByText('saved')).toBeTruthy();
  });

  it('shows field and form errors from a failed save', async () => {
    users.updateMe.mockRejectedValueOnce({
      response: { data: { error: { message: 'save failed', details: [{ path: ['displayName'], message: 'too short' }] } } },
    });
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('save failed')).toBeTruthy();
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(screen.getByText('too short')).toBeTruthy();
  });

  it('presigns, uploads to storage, then updates the avatar', async () => {
    await openEditor();
    const input = document.querySelector('input[type="file"]');
    const avatar = new File(['bytes'], 'a.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [avatar] } });

    await waitFor(() => expect(uploads.presign).toHaveBeenCalledWith({ kind: 'avatar', contentType: 'image/png', size: avatar.size }));
    expect(global.fetch).toHaveBeenCalledWith('https://storage/upload', {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: avatar,
    });
    await waitFor(() => expect(users.updateAvatar).toHaveBeenCalledWith({ key: 'avatar/1/a.png' }));
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ avatarUrl: 'https://cdn/avatar.png' }));
    expect(await screen.findByText('saved')).toBeTruthy();
  });

  it('reports a storage failure without updating the avatar', async () => {
    global.fetch.mockResolvedValueOnce({ ok: false, status: 500 });
    await openEditor();
    fireEvent.change(document.querySelector('input[type="file"]'), {
      target: { files: [new File(['bytes'], 'a.png', { type: 'image/png' })] },
    });

    expect(await screen.findByText('Storage returned 500')).toBeTruthy();
    expect(users.updateAvatar).not.toHaveBeenCalled();
  });

  it('stages an owned skin in the overlay and applies it only on save', async () => {
    await openEditor();
    await screen.findAllByText('Neon');
    fireEvent.click(skinCard('Dark').querySelector('button.ghost'));
    expect(skins.apply).not.toHaveBeenCalled();
    expect(screen.getAllByText('skins.pending').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(skins.apply).toHaveBeenCalledWith(11));
    expect(reloadUser).toHaveBeenCalled();
    expect(users.updateSettings).not.toHaveBeenCalled();
  });

  it('stages a reset back to the default skin', async () => {
    useAuth.mockReturnValue({ user: { ...user, profileSkin: { id: 11 } }, setUser, reloadUser });
    await openEditor();
    await screen.findAllByText('Dark');
    fireEvent.click(screen.getByRole('button', { name: 'skins.none' }));
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(skins.reset).toHaveBeenCalled());
    expect(skins.apply).not.toHaveBeenCalled();
  });

  it('allows an unowned skin to be previewed without staging it', async () => {
    await openEditor();
    await screen.findAllByText('Neon');
    fireEvent.click(screen.getByRole('button', { name: 'skins.preview: Neon' }));
    expect(document.querySelector('.skin-preview-details h2').textContent).toBe('Neon');
    expect(skinCard('Neon').querySelector('button.ghost').disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await waitFor(() => expect(users.updateMe).toHaveBeenCalled());
    expect(skins.apply).not.toHaveBeenCalled();
  });

  it('keeps the overlay open when a staged skin fails after the profile save', async () => {
    await openEditor();
    await screen.findAllByText('Dark');
    fireEvent.click(skinCard('Dark').querySelector('button.ghost'));
    skins.apply.mockRejectedValueOnce(new Error('skin failed'));
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('skin failed')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(users.updateMe).toHaveBeenCalledTimes(1);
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
    renderPage();

    expect(await screen.findByText('profile.violationTitle')).toBeTruthy();
    expect(screen.getByText(/profile.violationText/)).toBeTruthy();
    expect(screen.getByText(/profile.violationAction/)).toBeTruthy();
  });
});
