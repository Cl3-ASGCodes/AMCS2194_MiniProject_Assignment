import { fireEvent, render, screen } from '@testing-library/react';
import useDevRoleLogin from '../auth/useDevRoleLogin';
import DevRoleSwitcher from './DevRoleSwitcher';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => (options ? `${key}:${Object.values(options).join(',')}` : key),
  }),
}));
jest.mock('../auth/useDevRoleLogin', () => ({ __esModule: true, default: jest.fn() }));

const originalFlag = process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
const landing = { user: '/posts', creator: '/creator/tiers', moderator: '/posts', admin: '/admin/users' };
const roles = ['user', 'creator', 'moderator', 'admin'];

describe('DevRoleSwitcher', () => {
  const loginAsRole = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useDevRoleLogin.mockReturnValue({
      roles,
      landing,
      loginAsRole,
      busyRole: '',
      error: '',
      signedInAs: '',
    });
  });

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    else process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = originalFlag;
  });

  it('renders one-click role buttons only when dev login is enabled', () => {
    const { container, rerender } = render(<DevRoleSwitcher />);
    fireEvent.click(screen.getByText('dev.label'));

    roles.forEach((role) => {
      expect(screen.getByText(`dev.switchTo:dev.roles.${role}`)).toBeTruthy();
    });

    delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    rerender(<DevRoleSwitcher />);
    expect(container.querySelector('.dev-login')).toBeNull();
  });

  it('logs in on button press and shows busy state', () => {
    useDevRoleLogin.mockReturnValue({
      roles,
      landing,
      loginAsRole,
      busyRole: 'creator',
      error: '',
      signedInAs: '',
    });
    render(<DevRoleSwitcher />);
    fireEvent.click(screen.getByText('dev.label'));

    screen.getAllByRole('button').forEach((button) => expect(button.disabled).toBe(true));
    expect(screen.getByText('common.loading')).toBeTruthy();
  });

  it('shows the signed-in role and API error', () => {
    useDevRoleLogin.mockReturnValue({
      roles,
      landing,
      loginAsRole,
      busyRole: '',
      error: 'token failed',
      signedInAs: 'user',
    });
    render(<DevRoleSwitcher />);
    fireEvent.click(screen.getByText('dev.label'));

    expect(screen.getByText('token failed')).toBeTruthy();
    expect(screen.getByText('dev.signedInAs:dev.roles.user')).toBeTruthy();

    fireEvent.click(screen.getByText('dev.switchTo:dev.roles.admin'));
    expect(loginAsRole).toHaveBeenCalledWith('admin');
  });
});
