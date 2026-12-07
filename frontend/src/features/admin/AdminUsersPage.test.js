import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminUsersPage from './AdminUsersPage';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorCode: (err) => err?.response?.data?.error?.code,
  errorMessage: (err) => err?.response?.data?.error?.message || err?.message || 'error',
  fieldErrors: () => ({}),
}));
const mockNotify = jest.fn();
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: mockNotify }) }));
jest.mock('../../api/modules', () => ({
  admin: {
    listUsers: jest.fn(),
    listUserRoles: jest.fn(),
    setUserStatus: jest.fn(),
    grantUserRole: jest.fn(),
    revokeUserRole: jest.fn(),
  },
  forum: { listCategories: jest.fn() },
  users: { getByUsername: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  ROLE_LABELS: {
    user: 'roles.user', creator: 'roles.creator', moderator: 'roles.moderator', admin: 'roles.admin',
    post_moderator: 'roles.post_moderator', forum_moderator: 'roles.forum_moderator', forum_owner: 'roles.forum_owner',
  },
  useAuth: jest.fn(),
}));

import { admin, forum, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('AdminUsersPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    useAuth.mockReturnValue({ user: { id: 1, role: 'admin' } });
    users.getByUsername.mockResolvedValue({
      data: { id: 2, username: 'target', role: 'user', roles: ['user'] },
    });
    admin.listUsers.mockResolvedValue({
      data: [{
        id: 2, username: 'target', email: 'target@example.com', role: 'user', accountStatus: 'active',
      }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    forum.listCategories.mockResolvedValue({ data: [{ id: 7, categoryName: 'Art' }] });
    admin.listUserRoles.mockResolvedValue({ data: [{ id: 9, roleName: 'admin' }] });
    admin.grantUserRole.mockResolvedValue({ data: { id: 10, roleName: 'post_moderator' } });
    admin.setUserStatus.mockResolvedValue({ data: {} });
  });

  const search = async () => {
    render(<AdminUsersPage />);
    fireEvent.change(screen.getByLabelText('admin.lookupUsername'), { target: { value: 'target' } });
    fireEvent.click(screen.getByRole('button', { name: 'admin.lookup' }));
    await screen.findByText('admin.roleManagement');
  };

  it('grants post_moderator with the minimum eligibility floors', async () => {
    await search();

    fireEvent.change(screen.getByLabelText('admin.roleName'), { target: { value: 'post_moderator' } });
    fireEvent.click(screen.getByRole('button', { name: 'admin.grantRole' }));

    await waitFor(() => expect(admin.grantUserRole).toHaveBeenCalledWith(2, {
      roleName: 'post_moderator',
      eligibility: { minAgeDays: 30, minApprovedPosts: 50 },
    }));
    expect(await screen.findByText('admin.roleGranted')).toBeTruthy();
  });

  it('warns when the last admin cannot be revoked', async () => {
    admin.revokeUserRole.mockRejectedValue({
      response: { data: { error: { code: 'LAST_ADMIN_PROTECTED', message: 'Cannot revoke' } } },
    });
    await search();

    fireEvent.click(screen.getByRole('button', { name: 'admin.revokeRole' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));

    expect(await screen.findByText('admin.lastAdminProtected')).toBeTruthy();
  });

  it('renders forum category options for scoped roles', async () => {
    await search();

    fireEvent.change(screen.getByLabelText('admin.roleName'), { target: { value: 'forum_moderator' } });

    expect(await screen.findByText('Art')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('admin.forumCategory'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'admin.grantRole' }));

    await waitFor(() => expect(admin.grantUserRole).toHaveBeenCalledWith(2, {
      roleName: 'forum_moderator',
      scopeType: 'forum_category',
      scopeId: 7,
    }));
  });

  it('surfaces category load failures with a retry action', async () => {
    forum.listCategories.mockRejectedValue(new Error('Categories unavailable'));
    await search();

    fireEvent.change(screen.getByLabelText('admin.roleName'), { target: { value: 'forum_moderator' } });

    expect(await screen.findByText(/Categories unavailable/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
  });

  it('reloads role grants after a mutation', async () => {
    await search();
    expect(admin.listUserRoles).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'admin.grantRole' }));

    await waitFor(() => expect(admin.grantUserRole).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(admin.listUserRoles).toHaveBeenCalledTimes(2));
  });

  it('sends user table filters to the list API', async () => {
    render(<AdminUsersPage />);
    await screen.findByText('target');
    admin.listUsers.mockClear();

    fireEvent.change(screen.getByLabelText('admin.search'), { target: { value: 'targ' } });
    fireEvent.change(screen.getByLabelText('admin.status'), { target: { value: 'active' } });
    fireEvent.change(screen.getAllByLabelText('admin.role')[0], { target: { value: 'admin' } });

    await waitFor(() => expect(admin.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'targ', accountStatus: 'active', role: 'admin', page: 1 }),
      expect.anything(),
    ));
  });

  it('changes a user status through the dialog and reloads the table', async () => {
    render(<AdminUsersPage />);
    await screen.findByText('target');

    fireEvent.click(screen.getByRole('button', { name: 'admin.changeStatus' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('admin.newStatus'), { target: { value: 'suspended' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'admin.changeStatus' }));

    await waitFor(() => expect(admin.setUserStatus).toHaveBeenCalledWith(2, 'suspended'));
    await waitFor(() => expect(admin.listUsers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('admin.statusChanged', 'success'));
  });
});
