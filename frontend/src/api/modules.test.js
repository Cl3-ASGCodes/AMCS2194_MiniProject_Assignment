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
import { admin, dev, forum, items, moderation, posts, purchases, tiers, uploads } from './modules';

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

  it('fetches a single marketplace item with an encoded id and request options', async () => {
    const signal = new AbortController().signal;
    await items.get('item/1', { signal });
    expect(api.get).toHaveBeenCalledWith('/items/item%2F1', { signal });

    api.get.mockResolvedValueOnce({ data: { id: 2 } });
    expect(await items.get(2)).toEqual({ id: 2 });
    expect(api.get).toHaveBeenLastCalledWith('/items/2');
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

  it('puts raw upload bodies to the absolute presigned URL without unwrapping', async () => {
    const file = { name: 'post.png' };
    const response = { status: 200, data: {} };
    api.put.mockResolvedValueOnce(response);
    const result = await uploads.upload({
      uploadUrl: 'https://storage.example.com/posts/post.png',
      headers: { 'Content-Type': 'image/png' },
      file,
    });

    expect(api.put).toHaveBeenCalledWith(
      'https://storage.example.com/posts/post.png',
      file,
      { headers: { 'Content-Type': 'image/png' } },
    );
    expect(result).toBe(response);
  });

  it('posts a translation request and unwraps the envelope', async () => {
    const translated = { translatedContent: 'Hello' };
    api.post.mockResolvedValueOnce({ data: translated });
    const result = await posts.translate(12, { target: 'en' });

    expect(api.post).toHaveBeenCalledWith('/posts/12/translate', { target: 'en' });
    expect(result).toEqual(translated);
  });

  it('uses the canonical admin status path', async () => {
    await admin.setUserStatus(12, 'banned');
    expect(api.patch).toHaveBeenCalledWith('/admin/users/12/status', { accountStatus: 'banned' });
  });

  it('requests a dev token for the selected role', async () => {
    await dev.token('admin');
    expect(api.post).toHaveBeenCalledWith('/dev/token', { role: 'admin' });
  });

  it('covers the role grant and revoke endpoints', async () => {
    await admin.listUserRoles(7);
    expect(api.get).toHaveBeenCalledWith('/admin/users/7/roles');

    const grant = { roleName: 'post_moderator', eligibility: { minAgeDays: 30, minApprovedPosts: 50 } };
    await admin.grantUserRole(7, grant);
    expect(api.post).toHaveBeenCalledWith('/admin/users/7/roles', grant);

    const revoke = { roleName: 'admin', confirm: true };
    await admin.revokeUserRole(7, revoke);
    expect(api.delete).toHaveBeenCalledWith('/admin/users/7/roles', { data: revoke });

    await admin.getAd(9);
    expect(api.get).toHaveBeenCalledWith('/admin/ads/9');
  });

  it('covers moderation report and post endpoints', async () => {
    await moderation.createReport({ targetType: 'feed_post', targetId: 3, category: 'other', reason: 'Spam content' });
    expect(api.post).toHaveBeenCalledWith('/moderation/reports', { targetType: 'feed_post', targetId: 3, category: 'other', reason: 'Spam content' });

    await moderation.listReports({ status: 'open', page: 2 });
    expect(api.get).toHaveBeenCalledWith('/moderation/reports', { params: { status: 'open', page: 2 } });

    await moderation.updateReport(4, { status: 'resolved', resolutionNote: 'handled' });
    expect(api.patch).toHaveBeenCalledWith('/moderation/reports/4', { status: 'resolved', resolutionNote: 'handled' });

    await moderation.moderatePost(5, { moderationStatus: 'hidden' });
    expect(api.patch).toHaveBeenCalledWith('/moderation/posts/5', { moderationStatus: 'hidden' });

    await moderation.listModerators();
    expect(api.get).toHaveBeenCalledWith('/moderation/moderators');
  });

  it('covers forum category, moderator and thread moderation endpoints', async () => {
    await forum.updateCategory(1, { categoryName: 'News' });
    expect(api.put).toHaveBeenCalledWith('/forum/categories/1', { categoryName: 'News' });

    await forum.leaveCategory(1, false);
    expect(api.post).toHaveBeenCalledWith('/forum/categories/1/leave', { confirm: false });

    await forum.deleteCategory(1, true);
    expect(api.delete).toHaveBeenCalledWith('/forum/categories/1', { data: { confirm: true } });

    await forum.assignModerator(1, 8);
    expect(api.post).toHaveBeenCalledWith('/forum/categories/1/moderators', { userId: 8 });

    await forum.revokeModerator(1, 8);
    expect(api.delete).toHaveBeenCalledWith('/forum/categories/1/moderators/8');

    await forum.moderateThread(2, { isPinned: true, isLocked: false });
    expect(api.patch).toHaveBeenCalledWith('/forum/threads/2/moderate', { isPinned: true, isLocked: false });
  });
});
