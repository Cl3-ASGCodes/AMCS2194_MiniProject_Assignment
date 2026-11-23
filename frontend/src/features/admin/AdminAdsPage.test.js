import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminAdsPage from './AdminAdsPage';
import { clearAsyncSectionCache } from '../../hooks/useAsyncSections';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
const mockNotify = jest.fn();
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: mockNotify }) }));
jest.mock('../../api/modules', () => ({
  admin: {
    listAds: jest.fn(),
    getAd: jest.fn(),
    createAd: jest.fn(),
    updateAd: jest.fn(),
    removeAd: jest.fn(),
  },
}));

import { admin } from '../../api/modules';

describe('AdminAdsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAsyncSectionCache();
    admin.listAds.mockResolvedValue({
      data: [{
        id: 1, adTitle: 'List title', adContent: 'old', mediaUrl: '', targetAudience: '',
        frequency: 1, status: 'draft', startDate: null, endDate: null,
      }],
      meta: { page: 1, limit: 20, total: 1, hasMore: false },
    });
    admin.getAd.mockResolvedValue({
      data: {
        id: 1, adTitle: 'Fresh title', adContent: 'fresh', mediaUrl: '', targetAudience: '',
        frequency: 2, status: 'active', startDate: null, endDate: null,
      },
    });
    admin.createAd.mockResolvedValue({ data: { id: 2 } });
    admin.updateAd.mockResolvedValue({ data: {} });
    admin.removeAd.mockResolvedValue({ data: {} });
  });

  it('loads the full ad before populating the edit form', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.click(screen.getByRole('button', { name: 'common.edit' }));

    await waitFor(() => expect(admin.getAd).toHaveBeenCalledWith(1, expect.objectContaining({ signal: expect.anything() })));
    await waitFor(() => expect(screen.getByLabelText('admin.adTitle').value).toBe('Fresh title'));
    expect(screen.getByLabelText('admin.adContent').value).toBe('fresh');
    expect(screen.getByLabelText('admin.frequency').value).toBe('2');
  });

  it('reloads the list after creating an ad', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');
    admin.listAds.mockClear();

    fireEvent.change(screen.getByLabelText('admin.adTitle'), { target: { value: 'New ad' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(admin.createAd).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(admin.listAds).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('admin.created')).toBeTruthy();
  });

  it('reloads the list after updating an ad', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');
    fireEvent.click(screen.getByRole('button', { name: 'common.edit' }));
    await waitFor(() => expect(screen.getByLabelText('admin.adTitle').value).toBe('Fresh title'));
    admin.listAds.mockClear();

    fireEvent.change(screen.getByLabelText('admin.adTitle'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(admin.updateAd).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(admin.listAds).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('admin.updated')).toBeTruthy();
  });

  it('reloads the list after deleting an ad', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');
    admin.listAds.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'admin.deleteAd' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.delete' }));

    await waitFor(() => expect(admin.removeAd).toHaveBeenCalledWith(1));
    await waitFor(() => expect(admin.listAds).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('admin.deleted')).toBeTruthy();
  });

  it('refetches the list when the status filter changes', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.click(screen.getByRole('button', { name: 'admin.statusActive' }));

    await waitFor(() => expect(admin.listAds).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'active', page: 1 }),
      expect.objectContaining({ signal: expect.anything() }),
    ));
  });

  it('uses section meta for pagination', async () => {
    admin.listAds.mockResolvedValue({
      data: [{
        id: 1, adTitle: 'List title', adContent: 'old', mediaUrl: '', targetAudience: '',
        frequency: 1, status: 'draft', startDate: null, endDate: null,
      }],
      meta: { page: 1, limit: 20, total: 45, hasMore: true },
    });
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    expect(screen.getByText('common.pageOf')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.next' }));

    await waitFor(() => expect(admin.listAds).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2 }),
      expect.anything(),
    ));
  });

  it('rejects an end date before the start date without calling the API', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.change(screen.getByLabelText('admin.startDate'), { target: { value: '2026-11-21T10:00' } });
    fireEvent.change(screen.getByLabelText('admin.endDate'), { target: { value: '2026-11-20T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('admin.invalidDates')).toBeTruthy();
    expect(admin.createAd).not.toHaveBeenCalled();
  });

  it('sends text, audience, and sort filters to the list API', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');
    admin.listAds.mockClear();

    fireEvent.change(screen.getByLabelText('admin.search'), { target: { value: 'summer' } });
    fireEvent.change(screen.getAllByLabelText('admin.targetAudience')[0], { target: { value: 'newcomers' } });
    fireEvent.change(screen.getByLabelText('admin.sort'), { target: { value: 'adTitle' } });

    await waitFor(() => expect(admin.listAds).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'summer', targetAudience: 'newcomers', sort: 'adTitle', page: 1 }),
      expect.anything(),
    ));
  });

  it('opens a preview modal for an existing ad', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.click(screen.getAllByRole('button', { name: 'admin.preview' })[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('admin.preview: List title')).toBeTruthy();
    expect(within(dialog).getByText('old')).toBeTruthy();
  });

  it('shows toast feedback after a successful create', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.change(screen.getByLabelText('admin.adTitle'), { target: { value: 'New ad' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('admin.created', 'success'));
  });
});
