jest.mock('../../src/services/storage', () => ({
  getObjectBuffer: jest.fn(),
  remove: jest.fn(),
}));

const load = () => {
  jest.resetModules();
  const storage = require('../../src/services/storage');
  const mod = require('../../src/services/imageModeration');
  return { storage, mod };
};

test('mock image moderation blocks marked buffer', async () => {
  process.env.IMAGE_MODERATION_PROVIDER = 'mock';
  const { mod } = load();
  const result = await mod.scanBuffer(Buffer.from('ACG_BLOCK_IMAGE'));
  expect(result.allowed).toBe(false);
  expect(result.provider).toBe('mock');
});

test('scanKey reads object buffer through storage', async () => {
  process.env.IMAGE_MODERATION_PROVIDER = 'mock';
  const { storage, mod } = load();
  storage.getObjectBuffer.mockResolvedValue({ buffer: Buffer.from('safe'), contentType: 'image/png' });
  const result = await mod.scanKey('post/1/a.png');
  expect(storage.getObjectBuffer).toHaveBeenCalledWith('post/1/a.png');
  expect(result.allowed).toBe(true);
});
