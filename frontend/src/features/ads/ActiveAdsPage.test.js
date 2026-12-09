import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ActiveAdsPage from './ActiveAdsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  ads: { listActive: jest.fn(), recordEvent: jest.fn() },
}));

import { ads } from '../../api/modules';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

describe('ActiveAdsPage', () => {
  const meta = { page: 1, limit: 20, total: 40, hasMore: true };

  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    ads.listActive.mockResolvedValue({
      data: [{ id: 1, adTitle: 'Ad one', adContent: 'First', mediaUrl: 'https://example.test/ad' }],
      meta,
    });
    ads.recordEvent.mockResolvedValue({});
  });

  afterEach(() => clearAsyncSectionCache());

  it('renders the list with pagination meta and records one impression', async () => {
    render(<ActiveAdsPage />);
    expect(await screen.findByText('Ad one')).toBeTruthy();
    expect(screen.getByText('common.pageOf')).toBeTruthy();
    expect(ads.listActive).toHaveBeenCalledWith({ page: 1, limit: expect.any(Number) }, expect.objectContaining({ signal: expect.anything() }));
    await waitFor(() => expect(ads.recordEvent).toHaveBeenCalledWith(1, 'impression'));
    expect(ads.recordEvent).toHaveBeenCalledTimes(1);
  });

  it('does not repeat impressions for an ad seen on another page', async () => {
    ads.listActive.mockImplementation((params) => Promise.resolve({
      data: [{ id: params.page, adTitle: `Ad page ${params.page}` }],
      meta: { ...meta, page: params.page },
    }));
    render(<ActiveAdsPage />);
    expect(await screen.findByText('Ad page 1')).toBeTruthy();
    await waitFor(() => expect(ads.recordEvent).toHaveBeenCalledWith(1, 'impression'));

    fireEvent.click(screen.getByRole('button', { name: 'common.next' }));
    expect(await screen.findByText('Ad page 2')).toBeTruthy();
    await waitFor(() => expect(ads.recordEvent).toHaveBeenCalledWith(2, 'impression'));

    fireEvent.click(screen.getByRole('button', { name: 'common.prev' }));
    expect(await screen.findByText('Ad page 1')).toBeTruthy();
    expect(ads.recordEvent.mock.calls.filter(([id, type]) => id === 1 && type === 'impression')).toHaveLength(1);
  });

  it('records a click and shows an alert when the event fails', async () => {
    ads.recordEvent.mockImplementation((id, type) => (
      type === 'click' ? Promise.reject(new Error('event failed')) : Promise.resolve({})
    ));
    render(<ActiveAdsPage />);
    expect(await screen.findByText('Ad one')).toBeTruthy();

    fireEvent.click(screen.getByText('https://example.test/ad'));
    expect(await screen.findByText('event failed')).toBeTruthy();
    expect(ads.recordEvent).toHaveBeenCalledWith(1, 'click');
  });
});
