import { act, renderHook } from '@testing-library/react';
import { useNavigate } from 'react-router-dom';
import { dev } from '../api/modules';
import { errorMessage, setDevBypass } from '../api/client';
import { useAuth } from './AuthContext';
import useDevRoleLogin from './useDevRoleLogin';

jest.mock('react-router-dom', () => ({ useNavigate: jest.fn() }));
jest.mock('../api/modules', () => ({ dev: { token: jest.fn() } }));
jest.mock('../api/client', () => ({
  errorMessage: jest.fn((err) => err.message),
  setDevBypass: jest.fn(),
}));
jest.mock('./AuthContext', () => ({ useAuth: jest.fn() }));

const originalFlag = process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;

describe('useDevRoleLogin', () => {
  const applySession = jest.fn();
  const reloadUser = jest.fn();
  const navigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = '1';
    useAuth.mockReturnValue({ applySession, reloadUser });
    useNavigate.mockReturnValue(navigate);
    errorMessage.mockImplementation((err) => err.message);
    reloadUser.mockResolvedValue({ id: 1 });
    dev.token.mockResolvedValue({ data: { token: 'dev-token', user: { id: 1 } } });
  });

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    else process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER = originalFlag;
  });

  it('applies a dev token, reloads the user and opens the role landing page', async () => {
    const { result } = renderHook(() => useDevRoleLogin());

    await act(async () => {
      expect(await result.current.loginAsRole('creator')).toBe(true);
    });

    expect(dev.token).toHaveBeenCalledWith('creator');
    expect(applySession).toHaveBeenCalledWith({ accessToken: 'dev-token', user: { id: 1 } });
    expect(reloadUser).toHaveBeenCalledTimes(1);
    expect(setDevBypass).toHaveBeenCalledWith(true);
    expect(navigate).toHaveBeenCalledWith('/creator/tiers');
    expect(result.current.signedInAs).toBe('creator');
    expect(result.current.busyRole).toBe('');
  });

  it('reports API errors without changing navigation', async () => {
    dev.token.mockRejectedValue(new Error('token failed'));
    const { result } = renderHook(() => useDevRoleLogin());

    await act(async () => {
      expect(await result.current.loginAsRole('admin')).toBe(false);
    });

    expect(errorMessage).toHaveBeenCalled();
    expect(result.current.error).toBe('token failed');
    expect(setDevBypass).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refuses unsupported roles and disabled dev login', async () => {
    const { result } = renderHook(() => useDevRoleLogin());

    await act(async () => {
      expect(await result.current.loginAsRole('ghost')).toBe(false);
    });
    expect(dev.token).not.toHaveBeenCalled();

    delete process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER;
    await act(async () => {
      expect(await result.current.loginAsRole('admin')).toBe(false);
    });
    expect(dev.token).not.toHaveBeenCalled();
  });
});
