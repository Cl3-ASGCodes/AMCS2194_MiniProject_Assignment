import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../auth/AuthContext', () => ({ useAuth: jest.fn() }));

import { useAuth } from '../auth/AuthContext';

function LoginProbe() {
  const location = useLocation();
  return <span>{location.state?.from || 'no-from'}</span>;
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('preserves the query string when redirecting anon users to login', () => {
    useAuth.mockReturnValue({ status: 'anon' });

    render(
      <MemoryRouter
        initialEntries={['/reports?targetType=artwork&targetId=7']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/reports" element={<ProtectedRoute><span>secret</span></ProtectedRoute>} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('/reports?targetType=artwork&targetId=7')).toBeTruthy();
  });

  it('renders children for signed-in users', () => {
    useAuth.mockReturnValue({ status: 'authed' });

    render(
      <MemoryRouter
        initialEntries={['/reports?targetType=artwork&targetId=7']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/reports" element={<ProtectedRoute><span>secret</span></ProtectedRoute>} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('secret')).toBeTruthy();
  });
});
