import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportsPage from './ReportsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, fallback, options) => {
      let text = typeof fallback === 'string' ? fallback : key;
      if (options) {
        Object.entries(options).forEach(([name, value]) => {
          text = text.replaceAll(`{{${name}}}`, String(value));
        });
      }
      return text;
    },
  }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  moderation: { preserveEvidence: jest.fn(), createLegalCase: jest.fn(), exportLegalCase: jest.fn() },
  reports: { create: jest.fn(), list: jest.fn(), listMine: jest.fn(), update: jest.fn(), action: jest.fn(), remove: jest.fn() },
}));
jest.mock('../../auth/AuthContext', () => ({
  hasAnyRole: () => false,
  isAdmin: () => false,
  MODERATION_ROLES: [],
  useAuth: () => ({ user: { id: 1 } }),
}));

import { reports as reportsApi } from '../../api/modules';

const renderPage = (entry = '/reports') => render(
  <MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <ReportsPage />
  </MemoryRouter>,
);

describe('ReportsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    reportsApi.listMine.mockResolvedValue({ data: [] });
    reportsApi.create.mockResolvedValue({ data: { id: 5 } });
  });

  it('prefills and locks the target when redirected from a content page', async () => {
    renderPage('/reports?targetType=artwork&targetId=7&reportedUserId=3&returnTo=%2Fartworks%2F7');

    const typeSelect = await screen.findByLabelText('reports.targetType');
    const idInput = screen.getByLabelText('reports.targetId');
    expect(typeSelect.value).toBe('artwork');
    expect(idInput.value).toBe('7');
    expect(typeSelect.disabled).toBe(true);
    expect(idInput.disabled).toBe(true);
    expect(screen.getByText(/Reporting: reports\.targets\.artwork #7/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to content' }).getAttribute('href')).toBe('/artworks/7');
  });

  it('submits the locked target with the reported user', async () => {
    renderPage('/reports?targetType=artwork&targetId=7&reportedUserId=3&returnTo=%2Fartworks%2F7');

    fireEvent.change(await screen.findByLabelText('reports.reason'), { target: { value: 'stolen artwork repost' } });
    fireEvent.click(screen.getByRole('button', { name: 'reports.submit' }));

    await waitFor(() => expect(reportsApi.create).toHaveBeenCalled());
    expect(reportsApi.create).toHaveBeenCalledWith(expect.objectContaining({
      targetType: 'artwork', targetId: 7, reportedUserId: 3, reason: 'stolen artwork repost',
    }));
    expect(await screen.findByText('reports.submitted')).toBeTruthy();
  });

  it('falls back to manual entry for invalid redirect params', async () => {
    renderPage('/reports?targetType=bogus&targetId=abc');

    const typeSelect = await screen.findByLabelText('reports.targetType');
    expect(typeSelect.value).toBe('feed_post');
    expect(screen.getByLabelText('reports.targetId').disabled).toBe(false);
    expect(screen.queryByText(/Reporting:/)).toBeNull();
  });

  it('rejects external return paths', async () => {
    renderPage('/reports?targetType=content&targetId=9&returnTo=https%3A%2F%2Fevil.example%2F');

    await screen.findByLabelText('reports.targetType');
    expect(screen.queryByRole('link', { name: 'Back to content' })).toBeNull();
    expect(screen.getByLabelText('reports.targetId').value).toBe('9');
  });
});
