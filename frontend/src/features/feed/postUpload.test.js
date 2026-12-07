jest.mock('../../api/modules', () => ({
  uploads: { presign: jest.fn(), upload: jest.fn() },
}));

import { uploads } from '../../api/modules';
import { uploadFile } from './postUpload';

describe('uploadFile', () => {
  const file = { type: 'image/png', size: 1024 };
  const signed = {
    data: {
      key: 'posts/7/pic.png',
      uploadUrl: 'https://storage.example.com/posts/7/pic.png',
      headers: { 'Content-Type': 'image/png' },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    uploads.presign.mockResolvedValue(signed);
    uploads.upload.mockResolvedValue({ status: 200 });
  });

  it('presigns a post image, uploads the raw file and returns the key', async () => {
    const key = await uploadFile(file);

    expect(uploads.presign).toHaveBeenCalledWith({ kind: 'post', contentType: 'image/png', size: 1024 });
    expect(uploads.upload).toHaveBeenCalledWith({
      uploadUrl: signed.data.uploadUrl,
      headers: signed.data.headers,
      file,
    });
    expect(key).toBe('posts/7/pic.png');
  });

  it('accepts a presign response without an envelope', async () => {
    uploads.presign.mockResolvedValueOnce({
      key: 'posts/7/direct.png',
      uploadUrl: 'https://storage.example.com/posts/7/direct.png',
    });

    expect(await uploadFile(file)).toBe('posts/7/direct.png');
    expect(uploads.upload).toHaveBeenCalledWith(expect.objectContaining({ headers: {} }));
  });

  it.each(['application/pdf', 'video/mp4', ''])('rejects unsupported type %s before presigning', async (type) => {
    await expect(uploadFile({ type, size: 100 })).rejects.toThrow(/image/i);
    expect(uploads.presign).not.toHaveBeenCalled();
  });

  it('rejects files larger than 10MB locally', async () => {
    await expect(uploadFile({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 })).rejects.toThrow(/10MB/i);
    expect(uploads.presign).not.toHaveBeenCalled();
  });
});
