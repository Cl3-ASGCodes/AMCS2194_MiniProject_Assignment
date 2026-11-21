import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminAdsPage from './AdminAdsPage';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));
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
  });

  it('loads the full ad before populating the edit form', async () => {
    render(<AdminAdsPage />);
    await screen.findByText('List title');

    fireEvent.click(screen.getByRole('button', { name: 'common.edit' }));

    await waitFor(() => expect(admin.getAd).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.getByLabelText('admin.adTitle').value).toBe('Fresh title'));
    expect(screen.getByLabelText('admin.adContent').value).toBe('fresh');
    expect(screen.getByLabelText('admin.frequency').value).toBe('2');
  });
});
