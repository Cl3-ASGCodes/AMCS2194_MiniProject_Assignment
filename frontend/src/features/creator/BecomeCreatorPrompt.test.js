import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BecomeCreatorPrompt from './BecomeCreatorPrompt';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  users: { becomeCreator: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';

describe('BecomeCreatorPrompt', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders nothing for existing creators and admins', () => {
    useAuth.mockReturnValue({ user: { id: 1, roles: ['creator'] }, reloadUser: jest.fn() });
    const { container } = render(<BecomeCreatorPrompt />);
    expect(container.firstChild).toBeNull();

    useAuth.mockReturnValue({ user: { id: 1, roles: ['admin'] }, reloadUser: jest.fn() });
    const adminView = render(<BecomeCreatorPrompt />);
    expect(adminView.container.firstChild).toBeNull();
  });

  it('enrols a normal user once and reloads their roles', async () => {
    const reloadUser = jest.fn().mockResolvedValue({});
    useAuth.mockReturnValue({ user: { id: 2, roles: ['user'], accountStatus: 'active' }, reloadUser });
    users.becomeCreator.mockResolvedValue({});

    render(<BecomeCreatorPrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'Become a creator' }));

    await waitFor(() => expect(users.becomeCreator).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(reloadUser).toHaveBeenCalled());
  });
});
