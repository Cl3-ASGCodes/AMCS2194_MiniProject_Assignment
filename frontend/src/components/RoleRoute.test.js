import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoleRoute from './RoleRoute';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../auth/AuthContext', () => {
  const actual = jest.requireActual('../auth/AuthContext');
  return { ...actual, useAuth: jest.fn() };
});

import { MODERATION_ROLES, useAuth } from '../auth/AuthContext';

const renderRoute = (user, roles, requireVerified = false) => {
  useAuth.mockReturnValue({ user, status: 'authed' });
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <RoleRoute roles={roles} requireVerified={requireVerified}>
        <p>protected-content</p>
      </RoleRoute>
    </MemoryRouter>,
  );
};

describe('RoleRoute', () => {
  beforeEach(() => jest.clearAllMocks());

  it('allows a role that only exists in roles[]', () => {
    renderRoute({ role: 'user', roles: ['user', 'post_moderator'], accountStatus: 'active' }, ['post_moderator']);
    expect(screen.getByText('protected-content')).toBeTruthy();
  });

  it('blocks a missing real role even when the JWT role is admin', () => {
    renderRoute({ role: 'admin', roles: ['admin'], accountStatus: 'active' }, ['forum_owner']);
    expect(screen.queryByText('protected-content')).toBeNull();
    expect(screen.getByText('unauthorized.text')).toBeTruthy();
  });

  it('allows scoped forum roles on the moderation route', () => {
    renderRoute(
      { role: 'user', roles: ['user', 'forum_moderator'], grants: [{ role: 'forum_moderator', scopeType: 'forum_category', scopeId: '7' }], accountStatus: 'active' },
      MODERATION_ROLES,
    );
    expect(screen.getByText('protected-content')).toBeTruthy();
  });

  it('enforces verification separately from roles', () => {
    renderRoute({ role: 'user', roles: ['user', 'moderator'], accountStatus: 'pending' }, ['moderator'], true);
    expect(screen.queryByText('protected-content')).toBeNull();
    expect(screen.getByText('unauthorized.verifyText')).toBeTruthy();
  });
});
