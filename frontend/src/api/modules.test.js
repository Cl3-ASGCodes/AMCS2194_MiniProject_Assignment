jest.mock('./client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

import api from './client';
import { admin, purchases, tiers } from './modules';

describe('module API helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: [], meta: {} } });
    api.post.mockResolvedValue({ data: { data: {} } });
    api.put.mockResolvedValue({ data: { data: {} } });
    api.patch.mockResolvedValue({ data: { data: {} } });
    api.delete.mockResolvedValue({ data: { data: {} } });
  });

  it('forwards list params and unwraps the envelope', async () => {
    const result = await tiers.list({ creator_id: 7 });
    expect(api.get).toHaveBeenCalledWith('/tiers', { params: { creator_id: 7 } });
    expect(result).toEqual({ data: [], meta: {} });
  });

  it('adds the dev mock-payment header only when requested', async () => {
    await purchases.create({ itemId: 3, currency: 'MYR' }, { failPayment: true });
    expect(api.post).toHaveBeenCalledWith(
      '/purchases',
      { itemId: 3, currency: 'MYR' },
      { headers: { 'X-Mock-Payment': 'fail' } },
    );

    await purchases.create({ itemId: 3, currency: 'MYR' });
    expect(api.post).toHaveBeenLastCalledWith('/purchases', { itemId: 3, currency: 'MYR' }, {});
  });

  it('uses the canonical admin status path', async () => {
    await admin.setUserStatus(12, 'banned');
    expect(api.patch).toHaveBeenCalledWith('/admin/users/12/status', { accountStatus: 'banned' });
  });
});
